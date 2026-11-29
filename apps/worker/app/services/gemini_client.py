from typing import Type, TypeVar
from google import genai
from google.genai import types
from pydantic import BaseModel
from tenacity import retry, stop_after_attempt, wait_exponential
from app.config import get_settings

T = TypeVar("T", bound=BaseModel)


def get_genai_client() -> genai.Client:
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.gemini_api_key)


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10), reraise=True)
def generate_structured(
    prompt: str,
    schema_cls: Type[T],
    system_instruction: str | None = None,
    model: str | None = None,
) -> T:
    """Call Gemini generate_content with strict Pydantic JSON Schema output."""
    settings = get_settings()
    client = get_genai_client()
    chosen_model = model or settings.gemini_primary_model

    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=schema_cls,
        system_instruction=system_instruction,
    )

    response = client.models.generate_content(
        model=chosen_model,
        contents=prompt,
        config=config,
    )
    if not response.text:
        raise RuntimeError("Gemini returned empty response.text")
    return schema_cls.model_validate_json(response.text)


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10), reraise=True)
def generate_text(
    prompt: str,
    system_instruction: str | None = None,
    model: str | None = None,
) -> str:
    """Call Gemini generate_content for plain/Markdown text generation."""
    settings = get_settings()
    client = get_genai_client()
    chosen_model = model or settings.gemini_primary_model

    config = (
        types.GenerateContentConfig(system_instruction=system_instruction)
        if system_instruction
        else None
    )

    response = client.models.generate_content(
        model=chosen_model,
        contents=prompt,
        config=config,
    )
    return (response.text or "").strip()


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=1, max=8), reraise=True)
def embed_texts(texts: list[str]) -> list[list[float]]:
    """Generate 768-dim embeddings via gemini-embedding-001 in batches."""
    if not texts:
        return []
    settings = get_settings()
    client = get_genai_client()

    all_vectors: list[list[float]] = []
    batch_size = 20
    for idx in range(0, len(texts), batch_size):
        batch = texts[idx : idx + batch_size]
        response = client.models.embed_content(
            model=settings.gemini_embedding_model,
            contents=batch,
            config=types.EmbedContentConfig(
                output_dimensionality=settings.embedding_dimensions
            ),
        )
        for emb in response.embeddings:
            all_vectors.append(list(emb.values))
    return all_vectors
