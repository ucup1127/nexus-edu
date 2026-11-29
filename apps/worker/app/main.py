import logging
import uuid
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import (
    GenerateSyllabusRequest,
    GradeSubmissionRequest,
    IngestRequest,
    KnowledgeSearchRequest,
    PredictSkillsRequest,
    SuggestMaterialsRequest,
)
from app.security import verify_worker_secret
from app.services.discovery import suggest_learning_materials
from app.services.github_grader import grade_submission
from app.services.ingestion import process_material_ingestion, semantic_search_chunks
from app.services.mentor import generate_syllabus_and_tasks
from app.services.minio_client import (
    create_presigned_download_url,
    ensure_bucket_exists,
    upload_bytes_to_minio,
)
from app.services.radar import run_future_skill_prediction

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

app = FastAPI(
    title="NEXUS-EDU Heavy AI & Storage Worker",
    version="1.0.0",
    description="Self-hosted FastAPI worker for MinIO storage, PDF extraction, Gemini synthesis, GitHub code auditing, and 1-5 year skill radar.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict:
    minio_ok = False
    try:
        ensure_bucket_exists()
        minio_ok = True
    except Exception:
        minio_ok = False
    return {"status": "ok", "service": "nexus-edu-worker", "minio_ready": minio_ok}


@app.post("/worker/minio/upload", dependencies=[Depends(verify_worker_secret)])
async def upload_to_minio(
    file: UploadFile = File(...),
    user_id: str = Form(...),
) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    safe_name = (file.filename or "document.pdf").replace(" ", "_")
    object_key = f"{user_id}/{uuid.uuid4().hex[:12]}-{safe_name}"
    result = upload_bytes_to_minio(
        object_key=object_key,
        data=raw,
        content_type=file.content_type or "application/octet-stream",
    )
    return result


@app.get("/worker/minio/presign", dependencies=[Depends(verify_worker_secret)])
def presign_minio_object(object_key: str, expires_minutes: int = 30) -> dict:
    url = create_presigned_download_url(object_key=object_key, expires_minutes=expires_minutes)
    return {"url": url, "object_key": object_key}


@app.post("/worker/ingest", dependencies=[Depends(verify_worker_secret)])
def ingest_material(
    req: IngestRequest,
    background_tasks: BackgroundTasks,
    async_mode: bool = False,
) -> dict:
    if async_mode:
        background_tasks.add_task(process_material_ingestion, req)
        return {"material_id": req.material_id, "status": "QUEUED"}
    return process_material_ingestion(req)


@app.post("/worker/search-knowledge", dependencies=[Depends(verify_worker_secret)])
def search_knowledge(req: KnowledgeSearchRequest) -> dict:
    matches = semantic_search_chunks(req)
    return {"results": matches}


@app.post("/worker/generate-syllabus", dependencies=[Depends(verify_worker_secret)])
def generate_syllabus(req: GenerateSyllabusRequest) -> dict:
    return generate_syllabus_and_tasks(req)


@app.post("/worker/grade-submission", dependencies=[Depends(verify_worker_secret)])
def grade_submission_endpoint(
    req: GradeSubmissionRequest,
    background_tasks: BackgroundTasks,
    async_mode: bool = False,
) -> dict:
    if async_mode:
        background_tasks.add_task(grade_submission, req.submission_id)
        return {"submission_id": req.submission_id, "status": "QUEUED"}
    return grade_submission(req.submission_id)


@app.post("/worker/predict-skills", dependencies=[Depends(verify_worker_secret)])
def predict_skills(req: PredictSkillsRequest) -> dict:
    return run_future_skill_prediction(req)


@app.post("/worker/suggest-materials", dependencies=[Depends(verify_worker_secret)])
def suggest_materials(req: SuggestMaterialsRequest) -> dict:
    return suggest_learning_materials(req)
