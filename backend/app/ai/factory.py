from app.ai.asr.base import ASRProvider
from app.ai.asr.groq import GroqASR
from app.ai.asr.mock import MockASR
from app.core.config import Settings


def build_asr(settings: Settings) -> ASRProvider:
    if settings.asr_provider == "mock":
        return MockASR()
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is required")
    return GroqASR(api_key=settings.groq_api_key, model=settings.groq_asr_model)
