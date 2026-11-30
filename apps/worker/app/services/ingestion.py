import io
import logging
import re
import uuid
from typing import Optional
from urllib.parse import urlparse

import fitz  # PyMuPDF
import httpx
from bs4 import BeautifulSoup
from pgvector.psycopg import Vector
from pypdf import PdfReader

from app.db import get_db_conn
from app.schemas import IndonesianSynthesisOutput, IngestRequest, KnowledgeSearchRequest
from app.services.gemini_client import embed_texts, generate_structured
from app.services.minio_client import download_bytes_from_minio

logger = logging.getLogger(__name__)


def _extract_pdf_text(pdf_bytes: bytes) -> tuple[str, int]:
    """Extract text from PDF bytes using PyMuPDF with pypdf fallback."""
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        pages = [page.get_text("text") for page in doc]
        page_count = len(doc)
        doc.close()
        text = "\n\n".join(p.strip() for p in pages if p and p.strip())
        if text:
            return text, page_count
    except Exception as exc:
        logger.warning("PyMuPDF extraction failed, falling back to pypdf: %s", exc)

    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages = [page.extract_text() or "" for page in reader.pages]
    text = "\n\n".join(p.strip() for p in pages if p and p.strip())
    return text, len(reader.pages)


def _fetch_url_text(url: str) -> str:
    """Fetch and extract clean readable text from an article, PDF, or markdown URL."""
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only http/https URLs are supported")

    host = (parsed.hostname or "").lower()
    if "youtube.com" in host or "youtu.be" in host:
        raise ValueError(
            "Tautan video YouTube belum didukung untuk ekstraksi teks otomatis; buka tautan langsung atau gunakan materi teks/PDF/GitHub."
        )

    headers = {
        "User-Agent": "NEXUS-EDU-Bot/1.0 (+https://nexus-edu.local)"
    }
    with httpx.Client(timeout=25.0, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "").lower()
        if "application/pdf" in content_type or url.lower().endswith(".pdf"):
            text, _ = _extract_pdf_text(resp.content)
            return text

        if (
            "text/plain" in content_type
            or "text/markdown" in content_type
            or url.lower().endswith((".md", ".txt"))
        ):
            return resp.text

        soup = BeautifulSoup(resp.text, "lxml")
        for tag in soup(["script", "style", "noscript", "nav", "footer", "aside"]):
            tag.decompose()
        main_node = soup.find("article") or soup.find("main") or soup.body
        raw = main_node.get_text(separator="\n") if main_node else soup.get_text(separator="\n")
        lines = [re.sub(r"\s+", " ", line).strip() for line in raw.splitlines()]
        return "\n".join(line for line in lines if len(line) > 20)


def chunk_text(text: str, chunk_size: int = 1400, overlap: int = 180) -> list[str]:
    """Split normalized text into overlapping chunks suitable for embeddings."""
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if not cleaned:
        return []
    chunks: list[str] = []
    start = 0
    total = len(cleaned)
    while start < total:
        end = min(total, start + chunk_size)
        if end < total:
            # Prefer breaking at paragraph or sentence boundary
            boundary = max(cleaned.rfind("\n\n", start, end), cleaned.rfind(". ", start, end))
            if boundary > start + chunk_size // 2:
                end = boundary + 1
        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= total:
            break
        start = max(0, end - overlap)
    return chunks


def _synthesize_indonesian_knowledge(
    title: str,
    domain: str,
    original_language: str,
    full_text: str,
) -> IndonesianSynthesisOutput:
    """Translate & synthesize foreign technical/creative material into natural Indonesian."""
    excerpt = full_text[:28000]
    system_instruction = (
        "Anda adalah Principal Research Synthesizer dan Penerjemah Teknis Senior untuk sistem NEXUS-EDU. "
        "Tugas Anda menerjemahkan dan mensintesis materi berbahasa asing menjadi Bahasa Indonesia teknis "
        "yang alami, tajam, akurat, dan tidak kaku. Pertahankan istilah teknis kunci dalam kurung jika membantu "
        "(contoh: 'pengindeksan vektor (vector indexing)')."
    )
    prompt = f"""
Materi Sumber:
- Judul Asli: {title}
- Domain Belajar: {domain}
- Bahasa Asli: {original_language}

Konten Ekstrak (sampai 28.000 karakter pertama):
---
{excerpt}
---

Hasilkan sintesis pengetahuan terstruktur dalam Bahasa Indonesia yang meliputi:
1. `translated_title`: Judul yang natural dan akurat dalam Bahasa Indonesia.
2. `executive_summary_md`: Ringkasan komprehensif berbahasa Indonesia (format Markdown dengan subjudul yang rapi, meliputi konteks inti, mekanisme kerja, dan implikasi praktis).
3. `key_concepts`: 5-8 konsep kunci paling penting.
4. `mental_models`: 3-5 mental model atau prinsip arsitektural/kreatif yang dapat ditransfer ke proyek nyata.
5. `glossary`: 6-12 istilah teknis penting beserta terjemahan dan definisi ringkas dalam Bahasa Indonesia.
6. `practical_takeaways`: 4-6 langkah konkret yang bisa langsung dipraktikkan.
"""
    return generate_structured(
        prompt=prompt,
        schema_cls=IndonesianSynthesisOutput,
        system_instruction=system_instruction,
    )


def process_material_ingestion(req: IngestRequest) -> dict:
    """End-to-end ingestion: extract -> chunk -> embed -> Indonesian synthesis -> PostgreSQL."""
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                'UPDATE "Material" SET status = %s, "errorMessage" = NULL, "updatedAt" = NOW() WHERE id = %s RETURNING title',
                ("PROCESSING", req.material_id),
            )
            row = cur.fetchone()
            if not row:
                raise ValueError(f"Material {req.material_id} not found")
            material_title = row["title"]
        conn.commit()

    try:
        page_count: Optional[int] = None
        if req.minio_object_key:
            raw_bytes = download_bytes_from_minio(req.minio_object_key)
            if req.source_type in {"PDF", "EBOOK", "PAPER"}:
                extracted_text, page_count = _extract_pdf_text(raw_bytes)
            else:
                extracted_text = raw_bytes.decode("utf-8", errors="replace")
        elif req.source_url:
            extracted_text = _fetch_url_text(req.source_url)
        else:
            raise ValueError("Either minio_object_key or source_url must be provided")

        if len(extracted_text.strip()) < 50:
            raise ValueError("Extracted document text is empty or too short to process")

        chunks = chunk_text(extracted_text)
        # Cap chunks to 80 per document for predictable latency & API quota
        chunks = chunks[:80]
        embeddings = embed_texts(chunks)

        synthesis = _synthesize_indonesian_knowledge(
            title=material_title,
            domain=req.domain,
            original_language=req.original_language,
            full_text=extracted_text,
        )

        structured_notes = {
            "keyConcepts": synthesis.key_concepts,
            "mentalModels": synthesis.mental_models,
            "glossary": [g.model_dump() for g in synthesis.glossary],
            "practicalTakeaways": synthesis.practical_takeaways,
        }

        import json

        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute('DELETE FROM "MaterialChunk" WHERE "materialId" = %s', (req.material_id,))
                for idx, (chunk_str, vec) in enumerate(zip(chunks, embeddings)):
                    token_est = max(1, len(chunk_str.split()))
                    cur.execute(
                        """
                        INSERT INTO "MaterialChunk"
                        (id, "materialId", "chunkIndex", content, "tokenCount", embedding, "createdAt")
                        VALUES (%s, %s, %s, %s, %s, %s, NOW())
                        """,
                        (
                            f"chk_{uuid.uuid4().hex[:20]}",
                            req.material_id,
                            idx,
                            chunk_str,
                            token_est,
                            Vector(vec),
                        ),
                    )

                cur.execute(
                    """
                    UPDATE "Material"
                    SET status = 'READY',
                        "translatedTitle" = %s,
                        "indonesianSummary" = %s,
                        "structuredNotes" = %s::jsonb,
                        "rawExcerpt" = %s,
                        "pageCount" = %s,
                        "chunkCount" = %s,
                        "errorMessage" = NULL,
                        "updatedAt" = NOW()
                    WHERE id = %s
                    """,
                    (
                        synthesis.translated_title,
                        synthesis.executive_summary_md,
                        json.dumps(structured_notes),
                        extracted_text[:2000],
                        page_count,
                        len(chunks),
                        req.material_id,
                    ),
                )
            conn.commit()

        return {
            "material_id": req.material_id,
            "status": "READY",
            "translated_title": synthesis.translated_title,
            "chunk_count": len(chunks),
            "page_count": page_count,
        }
    except Exception as exc:
        logger.exception("Ingestion failed for material %s", req.material_id)
        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    'UPDATE "Material" SET status = %s, "errorMessage" = %s, "updatedAt" = NOW() WHERE id = %s',
                    ("FAILED", str(exc)[:1000], req.material_id),
                )
            conn.commit()
        raise


def semantic_search_chunks(req: KnowledgeSearchRequest) -> list[dict]:
    """Perform pgvector cosine similarity search across ingested materials."""
    query_vec = embed_texts([req.query])[0]
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            domain_filter = 'AND m.domain = %s::"LearningDomain"' if req.domain else ""
            params: list = [Vector(query_vec), req.user_id]
            if req.domain:
                params.append(req.domain)
            params.extend([Vector(query_vec), req.top_k])

            sql = f"""
                SELECT
                    mc.id,
                    mc."materialId" AS material_id,
                    m.title,
                    m."translatedTitle" AS translated_title,
                    m.domain,
                    mc."chunkIndex" AS chunk_index,
                    mc.content,
                    1 - (mc.embedding <=> %s) AS similarity
                FROM "MaterialChunk" mc
                JOIN "Material" m ON m.id = mc."materialId"
                WHERE m."userId" = %s
                  AND mc.embedding IS NOT NULL
                  {domain_filter}
                ORDER BY mc.embedding <=> %s
                LIMIT %s
            """
            cur.execute(sql, tuple(params))
            rows = cur.fetchall()
            return [dict(r) for r in rows]
