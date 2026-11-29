import json
import logging
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

import httpx

from app.config import get_settings
from app.db import get_db_conn
from app.schemas import PredictSkillsRequest, SkillRadarOutput
from app.services.gemini_client import generate_structured

logger = logging.getLogger(__name__)


def _fetch_arxiv_signals(max_results: int = 12) -> list[dict]:
    """Fetch recent cs.AI and cs.SE abstracts from arXiv Atom API."""
    url = (
        "https://export.arxiv.org/api/query?"
        f"search_query=cat:cs.AI+OR+cat:cs.SE&sortBy=submittedDate&sortOrder=descending&max_results={max_results}"
    )
    signals: list[dict] = []
    try:
        with httpx.Client(timeout=20.0, follow_redirects=True) as client:
            resp = client.get(url)
            resp.raise_for_status()
            root = ET.fromstring(resp.text)
            ns = {"atom": "http://www.w3.org/2005/Atom"}
            for entry in root.findall("atom:entry", ns):
                title = (entry.findtext("atom:title", "", ns) or "").strip().replace("\n", " ")
                summary = (entry.findtext("atom:summary", "", ns) or "").strip().replace("\n", " ")
                link = (entry.findtext("atom:id", "", ns) or "").strip()
                if title:
                    signals.append(
                        {
                            "source": "arXiv",
                            "title": title,
                            "url": link,
                            "summary": summary[:450],
                        }
                    )
    except Exception as exc:
        logger.warning("arXiv signal fetch failed: %s", exc)
    return signals


def _fetch_github_trending_signals(per_page: int = 12) -> list[dict]:
    """Fetch fast-rising GitHub repositories created/pushed recently."""
    settings = get_settings()
    since_date = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%d")
    url = (
        f"https://api.github.com/search/repositories?"
        f"q=created:>{since_date}+stars:>40&sort=stars&order=desc&per_page={per_page}"
    )
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "NEXUS-EDU-TrendRadar/1.0",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    signals: list[dict] = []
    try:
        with httpx.Client(timeout=20.0, headers=headers) as client:
            resp = client.get(url)
            resp.raise_for_status()
            for item in resp.json().get("items", []):
                signals.append(
                    {
                        "source": "GitHub",
                        "title": f"{item['full_name']} ({item.get('stargazers_count', 0)}★) - {item.get('language') or 'Multi'}",
                        "url": item["html_url"],
                        "summary": (item.get("description") or "")[:300],
                    }
                )
    except Exception as exc:
        logger.warning("GitHub trending signal fetch failed: %s", exc)
    return signals


def run_future_skill_prediction(req: PredictSkillsRequest) -> dict:
    """Compare live arXiv/GitHub signals against user's SkillNode graph and produce 1-5 year forecasts."""
    settings = get_settings()

    with get_db_conn() as conn:
        with conn.cursor() as cur:
            if req.user_id:
                cur.execute('SELECT id, email FROM "User" WHERE id = %s', (req.user_id,))
            else:
                cur.execute(
                    'SELECT id, email FROM "User" WHERE LOWER(email) = LOWER(%s) LIMIT 1',
                    (settings.allowed_owner_email,),
                )
            user_row = cur.fetchone()
            if not user_row:
                raise ValueError("Owner user not found in database; log in via NextAuth first.")
            user_id = user_row["id"]

            cur.execute(
                'SELECT name, domain, category, proficiency, "quadrantTag" FROM "SkillNode" WHERE "userId" = %s',
                (user_id,),
            )
            skills = [dict(r) for r in cur.fetchall()]

    arxiv_signals = _fetch_arxiv_signals()
    github_signals = _fetch_github_trending_signals()
    combined_signals = arxiv_signals + github_signals

    if not combined_signals:
        combined_signals = [
            {
                "source": "Industry",
                "title": "Agentic AI Systems, Eval-Driven Engineering & Multimodal Creative Direction",
                "url": "https://arxiv.org/list/cs.AI/recent",
                "summary": "Fallback baseline signal when external feeds are temporarily unreachable.",
            }
        ]

    system_instruction = (
        "Anda adalah Chief AI Strategist & Future-of-Work Forecaster di NEXUS-EDU. "
        "Analisis sinyal riset arXiv & GitHub terkini lalu bandingkan dengan SkillGraph user. "
        "Hasilkan matriks radar 3 horison (YEARS_1_2, YEARS_3_4, YEARS_5_PLUS) dan 3 kuadran: "
        "1. HIGH_LEVERAGE (skill komplementer bernilai tinggi yang wajib dipelajari berikutnya), "
        "2. COMMODITIZED (skill yang terotomatisasi AI sehingga usaha manual perlu dikurangi), "
        "3. HUMAN_MOAT (keunggulan strategis, empati, selera kreatif, storytelling, dan kepemimpinan manusia). "
        "Pastikan setiap kombinasi horison terwakili dengan tajam across SOFTWARE_AI, FOREIGN_LANG, dan CREATIVE_DIR."
    )

    prompt = f"""
Current User SkillGraph:
{json.dumps(skills, ensure_ascii=False)}

Live arXiv (cs.AI / cs.SE) & GitHub Trending Signals:
{json.dumps(combined_signals, ensure_ascii=False)}

Hasilkan minimal 9 hingga 12 item `forecasts` yang mencakup ketiga horizon (`YEARS_1_2`, `YEARS_3_4`, `YEARS_5_PLUS`)
dan ketiga kuadran (`HIGH_LEVERAGE`, `COMMODITIZED`, `HUMAN_MOAT`).
Setiap item harus merujuk pada `signal_sources` nyata dari daftar sinyal di atas bila relevan.
Tulis `rationale` dan `executive_brief` dalam Bahasa Indonesia teknis-strategis yang ringkas dan tajam.
"""

    radar_output = generate_structured(
        prompt=prompt,
        schema_cls=SkillRadarOutput,
        system_instruction=system_instruction,
        model=settings.gemini_coding_model,
    )

    batch_id = f"rad_{uuid.uuid4().hex[:14]}"
    injected_tasks: list[dict] = []

    high_leverage_items = [
        f for f in radar_output.forecasts if f.quadrant == "HIGH_LEVERAGE"
    ][: req.inject_top_n]
    high_leverage_keys = {(f.horizon, f.skill_name) for f in high_leverage_items}

    with get_db_conn() as conn:
        with conn.cursor() as cur:
            for item in radar_output.forecasts:
                is_injected = (item.horizon, item.skill_name) in high_leverage_keys
                cur.execute(
                    """
                    INSERT INTO "SkillForecast"
                    (id, "userId", "generatedBatchId", horizon, quadrant, "skillName", domain,
                     rationale, "signalSources", "confidenceScore", "injectedToBacklog", "createdAt")
                    VALUES (%s, %s, %s, %s::"ForecastHorizon", %s::"RadarQuadrant", %s, %s::"LearningDomain",
                            %s, %s::jsonb, %s, %s, NOW())
                    """,
                    (
                        f"frc_{uuid.uuid4().hex[:20]}",
                        user_id,
                        batch_id,
                        item.horizon,
                        item.quadrant,
                        item.skill_name,
                        item.domain,
                        item.rationale,
                        json.dumps([s.model_dump() for s in item.signal_sources]),
                        item.confidence_score,
                        is_injected,
                    ),
                )

                if is_injected:
                    task_id = f"tsk_{uuid.uuid4().hex[:20]}"
                    task_type = (
                        "CODING_GITHUB"
                        if item.domain == "SOFTWARE_AI"
                        else "ESSAY_TRANSLATION"
                        if item.domain == "FOREIGN_LANG"
                        else "CREATIVE_BRIEF"
                    )
                    cur.execute(
                        """
                        INSERT INTO "Task"
                        (id, "userId", title, domain, "taskType", difficulty, "estimatedMinutes",
                         "problemStatement", "realWorldContext", "technicalConstraints",
                         "acceptanceCriteria", "gradingRubric", status, "sm2Repetition",
                         "sm2IntervalDays", "sm2EaseFactor", "createdAt", "updatedAt")
                        VALUES (%s, %s, %s, %s::"LearningDomain", %s::"TaskType", 'ADVANCED'::"DifficultyLevel", 120,
                                %s, %s, %s, %s::jsonb, %s::jsonb, 'BACKLOG'::"TaskStatus", 0, 1, 2.5, NOW(), NOW())
                        """,
                        (
                            task_id,
                            user_id,
                            f"[RADAR {item.horizon}] Build Mastery Proof: {item.skill_name}",
                            item.domain,
                            task_type,
                            f"Rancang dan bangun artefak nyata untuk menguasai '{item.skill_name}' berdasarkan sinyal tren terkini.",
                            item.rationale,
                            [
                                "Sertakan dokumentasi arsitektur/keputusan desain yang jelas",
                                "Buktikan implementasi end-to-end dengan kasus uji atau contoh nyata",
                            ],
                            json.dumps(
                                [
                                    {
                                        "id": "AC-1",
                                        "criterion": f"Implementasi nyata konsep {item.skill_name}",
                                        "weight": 50,
                                        "verificationMethod": "Audit repositori / artefak tertulis",
                                    },
                                    {
                                        "id": "AC-2",
                                        "criterion": "Analisis trade-off, keamanan, dan skalabilitas",
                                        "weight": 50,
                                        "verificationMethod": "README / dokumentasi keputusan arsitektur",
                                    },
                                ]
                            ),
                            json.dumps(
                                {
                                    "passing_score": 80,
                                    "dimensions": [
                                        {
                                            "name": "Technical / Creative Depth",
                                            "max_points": 50,
                                            "description": "Kedalaman implementasi dan ketepatan konsep",
                                        },
                                        {
                                            "name": "Production Craft & Clarity",
                                            "max_points": 50,
                                            "description": "Kualitas struktur, dokumentasi, dan verifikasi",
                                        },
                                    ],
                                }
                            ),
                        ),
                    )
                    injected_tasks.append({"id": task_id, "skill_name": item.skill_name, "horizon": item.horizon})

        conn.commit()

    return {
        "batch_id": batch_id,
        "executive_brief": radar_output.executive_brief,
        "forecast_count": len(radar_output.forecasts),
        "signals_collected": len(combined_signals),
        "injected_tasks": injected_tasks,
    }
