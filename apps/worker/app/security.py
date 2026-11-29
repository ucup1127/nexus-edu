import hmac
from fastapi import Header, HTTPException, status
from app.config import get_settings


async def verify_worker_secret(
    x_worker_secret: str | None = Header(default=None, alias="X-Worker-Secret"),
) -> None:
    """Validate shared secret header sent from Vercel Next.js API or trusted cron."""
    settings = get_settings()
    if not settings.worker_api_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="WORKER_API_SECRET is not configured on worker",
        )
    if not x_worker_secret or not hmac.compare_digest(
        x_worker_secret, settings.worker_api_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Worker-Secret",
        )
