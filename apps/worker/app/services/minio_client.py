import io
from datetime import timedelta
from minio import Minio
from minio.error import S3Error
from app.config import get_settings


def get_minio_client() -> Minio:
    settings = get_settings()
    return Minio(
        settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )


def ensure_bucket_exists(client: Minio | None = None) -> str:
    settings = get_settings()
    mc = client or get_minio_client()
    bucket = settings.minio_bucket
    if not mc.bucket_exists(bucket):
        mc.make_bucket(bucket)
    return bucket


def upload_bytes_to_minio(
    object_key: str,
    data: bytes,
    content_type: str = "application/pdf",
) -> dict:
    mc = get_minio_client()
    bucket = ensure_bucket_exists(mc)
    stream = io.BytesIO(data)
    mc.put_object(
        bucket_name=bucket,
        object_name=object_key,
        data=stream,
        length=len(data),
        content_type=content_type,
    )
    return {"bucket": bucket, "object_key": object_key, "size_bytes": len(data)}


def download_bytes_from_minio(object_key: str) -> bytes:
    settings = get_settings()
    mc = get_minio_client()
    response = mc.get_object(settings.minio_bucket, object_key)
    try:
        return response.read()
    finally:
        response.close()
        response.release_conn()


def create_presigned_download_url(object_key: str, expires_minutes: int = 30) -> str:
    settings = get_settings()
    mc = get_minio_client()
    try:
        return mc.presigned_get_object(
            settings.minio_bucket,
            object_key,
            expires=timedelta(minutes=expires_minutes),
        )
    except S3Error as exc:
        raise RuntimeError(f"Failed to presign MinIO object {object_key}: {exc}") from exc
