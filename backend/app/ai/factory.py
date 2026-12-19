from app.ai.asr.base import ASRProvider
from app.ai.asr.groq import GroqASR
from app.ai.asr.mock import MockASR
from app.ai.extract.base import Extractor
from app.ai.extract.mock import MockExtractor
from app.ai.extract.openrouter import OpenRouterExtractor
from app.core.config import Settings


def build_asr(settings: Settings) -> ASRProvider:
    if settings.asr_provider == "mock":
        return MockASR()
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is required")
    return GroqASR(api_key=settings.groq_api_key, model=settings.groq_asr_model)


def build_extractor(settings: Settings) -> Extractor:
    if settings.llm_provider == "mock":
        return MockExtractor()
    if not settings.openrouter_api_key:
        raise RuntimeError("OPENROUTER_API_KEY is required")
    return OpenRouterExtractor(api_key=settings.openrouter_api_key, model=settings.openrouter_model)
