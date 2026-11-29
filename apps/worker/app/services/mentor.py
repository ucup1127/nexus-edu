import json
import uuid
from app.db import get_db_conn
from app.schemas import GenerateSyllabusRequest, GeneratedSyllabusOutput
from app.services.gemini_client import generate_structured


def generate_syllabus_and_tasks(req: GenerateSyllabusRequest) -> dict:
    """Generate a structured syllabus and portfolio-grade project tasks from ingested knowledge."""
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            if req.material_ids:
                cur.execute(
                    """
                    SELECT id, title, "translatedTitle", domain, "indonesianSummary", "structuredNotes"
                    FROM "Material"
                    WHERE "userId" = %s AND id = ANY(%s) AND status = 'READY'
                    """,
                    (req.user_id, req.material_ids),
                )
            else:
                cur.execute(
                    """
                    SELECT id, title, "translatedTitle", domain, "indonesianSummary", "structuredNotes"
                    FROM "Material"
                    WHERE "userId" = %s AND domain = %s::"LearningDomain" AND status = 'READY'
                    ORDER BY "createdAt" DESC
                    LIMIT 4
                    """,
                    (req.user_id, req.domain),
                )
            materials = cur.fetchall()

    material_context_parts: list[str] = []
    used_material_ids: list[str] = []
    for m in materials:
        used_material_ids.append(m["id"])
        summary = (m["indonesianSummary"] or "")[:3000]
        notes = json.dumps(m["structuredNotes"] or {}, ensure_ascii=False)[:1500]
        material_context_parts.append(
            f"### {m['translatedTitle'] or m['title']}\nSummary:\n{summary}\nNotes:\n{notes}"
        )

    material_context = (
        "\n\n".join(material_context_parts)
        if material_context_parts
        else "Tidak ada materi spesifik dipilih; gunakan standar industri terkini untuk domain ini."
    )

    domain_persona = {
        "SOFTWARE_AI": "Principal AI Systems Architect & Strict Tech Lead",
        "FOREIGN_LANG": "Principal Programming Languages & Systems Architect (TypeScript, Python, Go, Rust, SQL)",
        "CREATIVE_DIR": "Staff Backend, Web Framework & Database Architect (AdonisJS, Next.js, MongoDB, PostgreSQL, Docker)",
    }[req.domain]

    default_task_type = "CODING_GITHUB"

    system_instruction = (
        f"Anda adalah {domain_persona} di platform NEXUS-EDU. "
        "Platform ini dikhususkan untuk membangun keahlian teknologi dan portofolio rekayasa perangkat lunak nyata. "
        "Anda TIDAK PERNAH memberikan tugas teori pasif atau kuis pilihan ganda. "
        "Setiap tugas WAJIB berupa proyek coding nyata (mini-proyek atau capstone) yang di-push ke repositori GitHub dan layak dipamerkan di portofolio, "
        "lengkap dengan konteks dunia nyata, batasan teknis, kriteria penerimaan terukur, dan rubrik penilaian."
    )

    prompt = f"""
Buat silabus pembelajaran terstruktur dan tepat {req.task_count} Project-Based Tasks untuk:
- Domain: {req.domain}
- Level Target: {req.target_level}
- Fokus Topik Tambahan: {req.focus_topic or "Sintesis menyeluruh dari materi referensi"}
- Tipe Tugas Utama yang Disarankan: {default_task_type} (atau CAPSTONE untuk tugas terakhir)

Materi Referensi dari Knowledge Library:
{material_context}

Aturan Wajib:
1. Tulis deskripsi, problem statement, real-world context, constraints, acceptance criteria, dan grading rubric dalam Bahasa Indonesia teknis yang tajam dan jelas.
2. Setiap `grading_rubric` harus memiliki `passing_score: 80` dan total `max_points` dari seluruh `dimensions` sama dengan 100.
3. Setiap tugas harus menghasilkan proyek implementasi nyata yang dapat diverifikasi melalui repositori GitHub (`CODING_GITHUB` atau `CAPSTONE`).
"""

    generated = generate_structured(
        prompt=prompt,
        schema_cls=GeneratedSyllabusOutput,
        system_instruction=system_instruction,
    )

    syllabus_id = f"syl_{uuid.uuid4().hex[:20]}"
    created_tasks: list[dict] = []

    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO "Syllabus"
                (id, "userId", title, domain, "targetLevel", description, "materialIds", modules, "isActive", "createdAt", "updatedAt")
                VALUES (%s, %s, %s, %s::"LearningDomain", %s::"DifficultyLevel", %s, %s, %s::jsonb, TRUE, NOW(), NOW())
                """,
                (
                    syllabus_id,
                    req.user_id,
                    generated.title,
                    req.domain,
                    req.target_level,
                    generated.description,
                    used_material_ids,
                    json.dumps([m.model_dump() for m in generated.modules]),
                ),
            )

            for t in generated.tasks:
                task_id = f"tsk_{uuid.uuid4().hex[:20]}"
                cur.execute(
                    """
                    INSERT INTO "Task"
                    (id, "userId", "syllabusId", title, domain, "taskType", difficulty, "estimatedMinutes",
                     "problemStatement", "realWorldContext", "technicalConstraints", "acceptanceCriteria",
                     "gradingRubric", status, "sm2Repetition", "sm2IntervalDays", "sm2EaseFactor", "createdAt", "updatedAt")
                    VALUES (%s, %s, %s, %s, %s::"LearningDomain", %s::"TaskType", %s::"DifficultyLevel", %s,
                            %s, %s, %s, %s::jsonb, %s::jsonb, 'BACKLOG'::"TaskStatus", 0, 1, 2.5, NOW(), NOW())
                    """,
                    (
                        task_id,
                        req.user_id,
                        syllabus_id,
                        t.title,
                        req.domain,
                        t.task_type,
                        t.difficulty,
                        t.estimated_minutes,
                        t.problem_statement,
                        t.real_world_context,
                        t.technical_constraints,
                        json.dumps([c.model_dump() for c in t.acceptance_criteria]),
                        json.dumps(t.grading_rubric.model_dump()),
                    ),
                )
                created_tasks.append({"id": task_id, "title": t.title, "task_type": t.task_type})

        conn.commit()

    return {
        "syllabus_id": syllabus_id,
        "title": generated.title,
        "tasks_created": created_tasks,
    }
