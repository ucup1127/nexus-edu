import base64
import json
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import httpx

from app.config import get_settings
from app.db import get_db_conn
from app.schemas import GradingResultOutput
from app.services.gemini_client import generate_structured

logger = logging.getLogger(__name__)

CODE_EXTENSIONS = (
    ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".java", ".sql", ".prisma", ".yml", ".yaml", ".md"
)
PRIORITY_FILENAMES = (
    "readme.md", "package.json", "pyproject.toml", "requirements.txt", "schema.prisma", "dockerfile", "main.py"
)
SKIP_PATH_FRAGMENTS = ("node_modules/", ".next/", "dist/", "build/", "__pycache__/", ".git/", "lock.json", "package-lock")


def _parse_github_owner_repo(repo_url: str) -> tuple[str, str]:
    parsed = urlparse(repo_url.strip())
    if "github.com" not in parsed.netloc.lower():
        raise ValueError("URL must point to github.com")
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2:
        raise ValueError("Invalid GitHub repository URL; expected https://github.com/owner/repo")
    owner = parts[0]
    repo = re.sub(r"\.git$", "", parts[1])
    return owner, repo


def _fetch_github_snapshot(repo_url: str) -> dict:
    settings = get_settings()
    owner, repo = _parse_github_owner_repo(repo_url)
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "NEXUS-EDU-AutoGrader/1.0",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    with httpx.Client(timeout=25.0, headers=headers) as client:
        meta_resp = client.get(f"https://api.github.com/repos/{owner}/{repo}")
        meta_resp.raise_for_status()
        meta = meta_resp.json()
        default_branch = meta.get("default_branch", "main")

        tree_resp = client.get(
            f"https://api.github.com/repos/{owner}/{repo}/git/trees/{default_branch}?recursive=1"
        )
        tree_resp.raise_for_status()
        tree_items = [
            item
            for item in tree_resp.json().get("tree", [])
            if item.get("type") == "blob"
            and not any(skip in item.get("path", "").lower() for skip in SKIP_PATH_FRAGMENTS)
        ]

        all_paths = [item["path"] for item in tree_items]

        def _priority_key(item: dict) -> tuple[int, int]:
            path_l = item["path"].lower()
            is_priority = 0 if any(path_l.endswith(fn) for fn in PRIORITY_FILENAMES) else 1
            is_code = 0 if path_l.endswith(CODE_EXTENSIONS) else 2
            return (is_priority + is_code, item.get("size", 0))

        candidate_files = [
            item for item in sorted(tree_items, key=_priority_key)
            if item["path"].lower().endswith(CODE_EXTENSIONS) and item.get("size", 0) < 120_000
        ][:14]

        analyzed_files: list[dict] = []
        total_chars = 0
        max_total_chars = 42_000
        readme_excerpt = ""

        for item in candidate_files:
            if total_chars >= max_total_chars:
                break
            path = item["path"]
            blob_resp = client.get(
                f"https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={default_branch}"
            )
            if blob_resp.status_code != 200:
                continue
            blob_json = blob_resp.json()
            encoded = blob_json.get("content", "")
            if not encoded:
                continue
            try:
                decoded = base64.b64decode(encoded).decode("utf-8", errors="replace")
            except Exception:
                continue

            snippet = decoded[:6000]
            total_chars += len(snippet)
            if path.lower() == "readme.md":
                readme_excerpt = snippet[:2000]
            analyzed_files.append({"path": path, "content": snippet})

    return {
        "repoFullName": f"{owner}/{repo}",
        "defaultBranch": default_branch,
        "description": meta.get("description") or "",
        "language": meta.get("language") or "Unknown",
        "stars": meta.get("stargazers_count", 0),
        "fileCount": len(all_paths),
        "treePreview": all_paths[:120],
        "readmeExcerpt": readme_excerpt,
        "analyzedFiles": analyzed_files,
    }


def _compute_sm2(
    score: int,
    repetition: int,
    interval_days: int,
    ease_factor: float,
) -> tuple[int, int, float, datetime]:
    """Map 0-100 AI score to SM-2 quality (0-5) and compute next spaced repetition review."""
    if score >= 92:
        quality = 5
    elif score >= 80:
        quality = 4
    elif score >= 65:
        quality = 3
    elif score >= 50:
        quality = 2
    else:
        quality = 1

    if quality < 3:
        new_rep = 0
        new_interval = 1
    else:
        if repetition == 0:
            new_interval = 1
        elif repetition == 1:
            new_interval = 6
        else:
            new_interval = round(interval_days * ease_factor)
        new_rep = repetition + 1

    new_ef = ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    new_ef = max(1.3, round(new_ef, 2))
    next_review = datetime.now(timezone.utc) + timedelta(days=new_interval)
    return new_rep, new_interval, new_ef, next_review


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return f"{slug[:48]}-{uuid.uuid4().hex[:6]}"


def grade_submission(submission_id: str) -> dict:
    """Evaluate a GitHub repo or rich-text submission, update SM-2, and export to Portfolio if score >= 80."""
    settings = get_settings()

    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.*, t.title AS task_title, t.domain AS task_domain, t."taskType" AS task_type,
                       t.difficulty AS task_difficulty, t."problemStatement" AS problem_statement,
                       t."realWorldContext" AS real_world_context,
                       t."technicalConstraints" AS technical_constraints,
                       t."acceptanceCriteria" AS acceptance_criteria,
                       t."gradingRubric" AS grading_rubric,
                       t."sm2Repetition", t."sm2IntervalDays", t."sm2EaseFactor"
                FROM "Submission" s
                JOIN "Task" t ON t.id = s."taskId"
                WHERE s.id = %s
                """,
                (submission_id,),
            )
            sub = cur.fetchone()
            if not sub:
                raise ValueError(f"Submission {submission_id} not found")

            cur.execute(
                'UPDATE "Submission" SET status = %s, "errorMessage" = NULL, "updatedAt" = NOW() WHERE id = %s',
                ("GRADING", submission_id),
            )
        conn.commit()

    try:
        repo_snapshot: dict | None = None
        if sub["submissionType"] == "GITHUB_REPO":
            if not sub["githubRepoUrl"]:
                raise ValueError("githubRepoUrl is required for GITHUB_REPO submission")
            repo_snapshot = _fetch_github_snapshot(sub["githubRepoUrl"])
            files_rendered = "\n\n".join(
                f"=== FILE: {f['path']} ===\n{f['content']}"
                for f in repo_snapshot["analyzedFiles"]
            )
            submission_artifact = f"""
Submission Type: GitHub Repository
Repository: {repo_snapshot['repoFullName']} (branch: {repo_snapshot['defaultBranch']}, files: {repo_snapshot['fileCount']})
Live Demo URL: {sub['liveDemoUrl'] or 'Not provided'}
Author Notes: {sub['contentMarkdown'] or 'None'}

Repository Tree (first 120 paths):
{chr(10).join(repo_snapshot['treePreview'])}

Analyzed Core Files:
{files_rendered}
"""
            chosen_model = settings.gemini_coding_model
        else:
            submission_artifact = f"""
Submission Type: Rich Text / Editorial / Language Artifact
Live Demo / Reference URL: {sub['liveDemoUrl'] or 'Not provided'}

Submitted Content:
{sub['contentMarkdown'] or ''}
"""
            chosen_model = settings.gemini_primary_model

        system_instruction = (
            "Anda adalah Principal Engineer & Strict Creative/Technical Auditor untuk NEXUS-EDU. "
            "Lakukan audit jujur, kritis, konstruktif, dan berbasis bukti kode/teks terhadap rubrik dan kriteria penerimaan. "
            "Batas kelulusan (PASS) adalah skor >= 80. Jangan memberi skor >= 80 jika ada celah fungsional atau kualitas serius. "
            "Jika skor >= 80, sertakan `portfolio_draft` yang dipoles untuk etalase publik."
        )

        prompt = f"""
Audit submission berikut terhadap Task Brief:

Task Title: {sub['task_title']}
Domain: {sub['task_domain']} | Type: {sub['task_type']} | Difficulty: {sub['task_difficulty']}

Problem Statement:
{sub['problem_statement']}

Real-World Context:
{sub['real_world_context']}

Constraints:
{json.dumps(sub['technical_constraints'], ensure_ascii=False)}

Acceptance Criteria:
{json.dumps(sub['acceptance_criteria'], ensure_ascii=False)}

Grading Rubric:
{json.dumps(sub['grading_rubric'], ensure_ascii=False)}

--- ARTIFACT YANG DIAUDIT ---
{submission_artifact}
"""

        result = generate_structured(
            prompt=prompt,
            schema_cls=GradingResultOutput,
            system_instruction=system_instruction,
            model=chosen_model,
        )

        passed = result.score >= 80
        new_task_status = "PASSED" if passed else "REMEDIAL"
        new_rep, new_interval, new_ef, next_review = _compute_sm2(
            score=result.score,
            repetition=sub["sm2Repetition"],
            interval_days=sub["sm2IntervalDays"],
            ease_factor=sub["sm2EaseFactor"],
        )

        ai_critique_json = {
            "summary": result.summary,
            "strengths": result.strengths,
            "flaws": result.flaws,
            "securityAndOptimizationTips": result.security_and_optimization_tips,
            "rubricBreakdown": [r.model_dump() for r in result.rubric_breakdown],
        }
        revision_steps_json = [step.model_dump() for step in result.revision_steps]
        snapshot_meta = (
            {
                "repoFullName": repo_snapshot["repoFullName"],
                "defaultBranch": repo_snapshot["defaultBranch"],
                "fileCount": repo_snapshot["fileCount"],
                "analyzedFiles": [f["path"] for f in repo_snapshot["analyzedFiles"]],
                "readmeExcerpt": repo_snapshot["readmeExcerpt"],
            }
            if repo_snapshot
            else None
        )

        portfolio_id: str | None = None

        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE "Submission"
                    SET status = 'GRADED'::"GradingStatus",
                        score = %s,
                        passed = %s,
                        "aiCritique" = %s::jsonb,
                        "revisionSteps" = %s::jsonb,
                        "repoSnapshot" = %s::jsonb,
                        "gradedAt" = NOW(),
                        "updatedAt" = NOW()
                    WHERE id = %s
                    """,
                    (
                        result.score,
                        passed,
                        json.dumps(ai_critique_json),
                        json.dumps(revision_steps_json),
                        json.dumps(snapshot_meta) if snapshot_meta else None,
                        submission_id,
                    ),
                )

                cur.execute(
                    """
                    UPDATE "Task"
                    SET status = %s::"TaskStatus",
                        "sm2Repetition" = %s,
                        "sm2IntervalDays" = %s,
                        "sm2EaseFactor" = %s,
                        "nextReviewAt" = %s,
                        "updatedAt" = NOW()
                    WHERE id = %s
                    """,
                    (
                        new_task_status,
                        new_rep,
                        new_interval,
                        new_ef,
                        next_review,
                        sub["taskId"],
                    ),
                )

                # If REMEDIAL, automatically insert an SM-2 review session into StudySchedule for tomorrow
                if not passed:
                    cur.execute(
                        """
                        INSERT INTO "StudySchedule"
                        (id, "userId", "taskId", title, domain, "scheduledDate", "startTimeLabel",
                         "durationMinutes", "isReviewSession", status, "syncedToN8n", notes, "createdAt", "updatedAt")
                        VALUES (%s, %s, %s, %s, %s::"LearningDomain", %s, '19:30', 60, TRUE, 'PLANNED'::"ScheduleStatus",
                                FALSE, %s, NOW(), NOW())
                        """,
                        (
                            f"sch_{uuid.uuid4().hex[:20]}",
                            sub["userId"],
                            sub["taskId"],
                            f"[REMEDIAL SM-2] {sub['task_title']}",
                            sub["task_domain"],
                            next_review,
                            f"Auto-scheduled after score {result.score}/100. Review AI revision steps.",
                        ),
                    )

                # Auto-Portfolio Export when score >= 80
                if passed:
                    draft = result.portfolio_draft
                    subtitle = (
                        draft.subtitle
                        if draft
                        else f"Verified {sub['task_domain']} Case Study ({result.score}/100)"
                    )
                    summary_md = (
                        draft.summary_markdown
                        if draft
                        else f"### Overview\n{result.summary}\n\n### Key Strengths\n"
                        + "\n".join(f"- {s}" for s in result.strengths)
                    )
                    arch_notes = draft.architecture_notes if draft else result.summary
                    tech_stack = draft.tech_stack if draft else [sub["task_domain"]]
                    highlights = (
                        {
                            "problemSolved": draft.problem_solved,
                            "keyMetrics": draft.key_metrics,
                            "mentorQuote": draft.mentor_quote,
                        }
                        if draft
                        else {
                            "problemSolved": sub["problem_statement"][:260],
                            "keyMetrics": [f"AI Audit Score: {result.score}/100"],
                            "mentorQuote": result.summary[:220],
                        }
                    )

                    portfolio_id = f"prf_{uuid.uuid4().hex[:20]}"
                    cur.execute(
                        """
                        INSERT INTO "PortfolioProject"
                        (id, "userId", "taskId", "submissionId", slug, title, subtitle, domain,
                         "summaryMarkdown", "architectureNotes", "techStack", highlights, score,
                         "githubRepoUrl", "liveDemoUrl", "isPublished", featured, "publishedAt", "updatedAt")
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s::"LearningDomain",
                                %s, %s, %s, %s::jsonb, %s, %s, %s, TRUE, %s, NOW(), NOW())
                        ON CONFLICT ("taskId") DO UPDATE SET
                            "submissionId" = EXCLUDED."submissionId",
                            subtitle = EXCLUDED.subtitle,
                            "summaryMarkdown" = EXCLUDED."summaryMarkdown",
                            "architectureNotes" = EXCLUDED."architectureNotes",
                            "techStack" = EXCLUDED."techStack",
                            highlights = EXCLUDED.highlights,
                            score = EXCLUDED.score,
                            "githubRepoUrl" = EXCLUDED."githubRepoUrl",
                            "liveDemoUrl" = EXCLUDED."liveDemoUrl",
                            "updatedAt" = NOW()
                        RETURNING id
                        """,
                        (
                            portfolio_id,
                            sub["userId"],
                            sub["taskId"],
                            submission_id,
                            _slugify(sub["task_title"]),
                            sub["task_title"],
                            subtitle,
                            sub["task_domain"],
                            summary_md,
                            arch_notes,
                            tech_stack,
                            json.dumps(highlights),
                            result.score,
                            sub["githubRepoUrl"],
                            sub["liveDemoUrl"],
                            result.score >= 90,
                        ),
                    )
                    portfolio_row = cur.fetchone()
                    if portfolio_row:
                        portfolio_id = portfolio_row["id"]

            conn.commit()

        return {
            "submission_id": submission_id,
            "score": result.score,
            "passed": passed,
            "task_status": new_task_status,
            "portfolio_project_id": portfolio_id,
            "sm2_next_review": next_review.isoformat(),
        }
    except Exception as exc:
        logger.exception("Auto-grading failed for submission %s", submission_id)
        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    'UPDATE "Submission" SET status = %s, "errorMessage" = %s, "updatedAt" = NOW() WHERE id = %s',
                    ("FAILED", str(exc)[:1000], submission_id),
                )
            conn.commit()
        raise
