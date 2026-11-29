from contextlib import contextmanager
from typing import Iterator
import psycopg
from psycopg.rows import dict_row
from pgvector.psycopg import register_vector
from app.config import get_settings


def _normalize_dsn(url: str) -> str:
    # Strip Prisma-specific ?schema=public query param if present
    if "?schema=" in url:
        base, query = url.split("?", 1)
        params = [p for p in query.split("&") if not p.startswith("schema=")]
        return f"{base}?{'&'.join(params)}" if params else base
    return url


@contextmanager
def get_db_conn() -> Iterator[psycopg.Connection]:
    settings = get_settings()
    dsn = _normalize_dsn(settings.database_url)
    with psycopg.connect(dsn, row_factory=dict_row) as conn:
        register_vector(conn)
        yield conn
