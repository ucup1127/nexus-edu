import json
import logging
import xml.etree.ElementTree as ET
from urllib.parse import quote_plus

import httpx

from app.config import get_settings
from app.db import get_db_conn
from app.schemas import SuggestMaterialsRequest, SuggestedRoadmapOutput
from app.services.gemini_client import generate_structured

logger = logging.getLogger(__name__)


def _search_github_references(topic: str, limit: int = 5) -> list[dict]:
    """Fetch top starred/relevant GitHub repositories for a technology topic."""
    settings = get_settings()
    url = (
        f"https://api.github.com/search/repositories?"
        f"q={quote_plus(topic)}&sort=stars&order=desc&per_page={limit}"
    )
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "NEXUS-EDU-Discovery/1.0",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    results: list[dict] = []
    try:
        with httpx.Client(timeout=15.0, headers=headers) as client:
            resp = client.get(url)
            resp.raise_for_status()
            for item in resp.json().get("items", []):
                results.append(
                    {
                        "title": item["full_name"],
                        "url": item["html_url"],
                        "homepage": item.get("homepage") or "",
                        "stars": item.get("stargazers_count", 0),
                        "description": (item.get("description") or "")[:240],
                    }
                )
    except Exception as exc:
        logger.warning("GitHub discovery search failed for %s: %s", topic, exc)
    return results


def _search_arxiv_references(topic: str, limit: int = 4) -> list[dict]:
    """Fetch relevant computer science / AI research papers from arXiv."""
    url = (
        "https://export.arxiv.org/api/query?"
        f"search_query=all:{quote_plus(topic)}&sortBy=relevance&max_results={limit}"
    )
    results: list[dict] = []
    try:
        with httpx.Client(timeout=15.0, follow_redirects=True) as client:
            resp = client.get(url)
            resp.raise_for_status()
            root = ET.fromstring(resp.text)
            ns = {"atom": "http://www.w3.org/2005/Atom"}
            for entry in root.findall("atom:entry", ns):
                title = (entry.findtext("atom:title", "", ns) or "").strip().replace("\n", " ")
                link = (entry.findtext("atom:id", "", ns) or "").strip()
                summary = (entry.findtext("atom:summary", "", ns) or "").strip().replace("\n", " ")
                if title and link:
                    results.append(
                        {
                            "title": title,
                            "url": link,
                            "summary": summary[:240],
                        }
                    )
    except Exception as exc:
        logger.warning("arXiv discovery search failed for %s: %s", topic, exc)
    return results


def suggest_learning_materials(req: SuggestMaterialsRequest) -> dict:
    """Discover & curate technical study materials + a portfolio project output for any tech topic."""
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                'SELECT name, proficiency FROM "SkillNode" WHERE "userId" = %s ORDER BY proficiency DESC LIMIT 12',
                (req.user_id,),
            )
            current_skills = [dict(r) for r in cur.fetchall()]

    github_refs = _search_github_references(req.topic)
    arxiv_refs = _search_arxiv_references(req.topic)

    system_instruction = (
        "Anda adalah Principal Tech Mentor & Curriculum Architect di NEXUS-EDU. "
        "Aplikasi ini khusus membantu developer menguasai teknologi (bahasa pemrograman, framework seperti AdonisJS/Next.js/FastAPI, "
        "database seperti MongoDB/PostgreSQL, DevOps, dan AI Engineering) dengan OUTPUT AKHIR berupa PROYEK PORTOFOLIO NYATA. "
        "Berikan saran sumber materi yang akurat, valid, dan terpercaya (dokumentasi resmi, artikel mendalam, paper, atau repo GitHub rujukan). "
        "Tulis seluruh penjelasan dalam Bahasa Indonesia teknis yang jernih dan memotivasi."
    )

    prompt = f"""
User ingin mempelajari topik teknologi: "{req.topic}"
Level target: {req.target_level}
Domain pilihan (opsional): {req.domain or "Pilih otomatis yang paling tepat"}
Catatan mapping domain internal:
- SOFTWARE_AI = AI, Data & Arsitektur Sistem
- FOREIGN_LANG = Bahasa Pemrograman (TypeScript, Python, Go, Rust, SQL, dll.)
- CREATIVE_DIR = Framework, Backend, Frontend & Database (AdonisJS, Next.js, MongoDB, PostgreSQL, Docker, dll.)

Skill yang sudah dimiliki user saat ini:
{json.dumps(current_skills, ensure_ascii=False)}

Referensi GitHub nyata yang ditemukan:
{json.dumps(github_refs, ensure_ascii=False)}

Referensi paper arXiv terkait (jika relevan):
{json.dumps(arxiv_refs, ensure_ascii=False)}

Tugas Anda:
1. Jelaskan secara ringkas mengapa topik "{req.topic}" bernilai tinggi untuk portofolio.
2. Susun 3-5 langkah belajar urut (`learning_steps`).
3. Rekomendasikan 4-6 sumber belajar terbaik (`recommended_resources`) dengan URL yang benar-benar valid (utamakan dokumentasi resmi framework/bahasa tersebut, homepage resmi dari referensi GitHub di atas, repo rujukan, atau paper arXiv di atas — JANGAN mengarang URL palsu).
4. Berikan `capstone_project_idea` yang konkret, siap dibangun di GitHub, dan layak masuk portofolio engineering.
"""

    roadmap = generate_structured(
        prompt=prompt,
        schema_cls=SuggestedRoadmapOutput,
        system_instruction=system_instruction,
    )

    return roadmap.model_dump()
