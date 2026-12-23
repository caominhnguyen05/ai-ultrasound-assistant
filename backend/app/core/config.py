from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DRIVER_PREFIX = "postgresql+psycopg://"


def normalize_database_url(url: str) -> str:
    """Rewrite postgres:// and postgresql:// to the psycopg 3 SQLAlchemy dialect."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return _DRIVER_PREFIX + url[len(prefix) :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    cors_origins: str = ""
    cors_origin_regex: str = ""
    log_level: str = "INFO"
    app_version: str = "0.1.0"
    asr_provider: Literal["groq", "mock"] = "mock"
    groq_api_key: str | None = None
    groq_asr_model: str = "whisper-large-v3"
    llm_provider: Literal["openrouter", "mock"] = "mock"
    openrouter_api_key: str | None = None
    openrouter_model: str = "openai/gpt-5.4-mini"
    audio_store: Literal["local", "s3"] = "local"
    audio_local_dir: str = ".local_storage/audio"
    aws_region: str | None = None
    aws_s3_bucket: str | None = None
    max_audio_bytes: int = 10_000_000
    max_utterance_seconds: int = 60
    daily_utterance_cap: int = 200
    auth_provider: Literal["auth0", "disabled"] = "auth0"
    auth0_domain: str | None = None
    auth0_audience: str | None = None
    # Account management only (admin pages); without them the app runs but cannot change accounts.
    auth0_client_id: str | None = None
    auth0_mgmt_client_id: str | None = None
    auth0_mgmt_client_secret: str | None = None

    @field_validator("daily_utterance_cap", mode="before")
    @classmethod
    def _empty_cap_means_default(cls, value):
        return 200 if isinstance(value, str) and not value.strip() else value

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        return normalize_database_url(value)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
