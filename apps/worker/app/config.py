from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql://nexus:nexus_strong_password@localhost:5432/nexus_edu"
    worker_api_secret: str = "dev-worker-secret"
    allowed_owner_email: str = "owner@example.com"

    # Gemini API
    gemini_api_key: str = ""
    gemini_primary_model: str = "gemini-4-hydrogen"
    gemini_coding_model: str = "gemini-4-carbon"
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768

    # MinIO Object Storage
    minio_endpoint: str = "minio:9000"
    minio_access_key: str = "nexus_minio_admin"
    minio_secret_key: str = "nexus_minio_super_secret_key"
    minio_bucket: str = "nexus-materials"
    minio_secure: bool = False

    # GitHub & n8n
    github_token: str = ""
    n8n_webhook_url: str = ""
    n8n_webhook_secret: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
