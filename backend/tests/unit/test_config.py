import pytest
from pydantic import ValidationError

from app.core.config import Settings, normalize_database_url


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("postgresql://u:p@h/db?sslmode=require", "postgresql+psycopg://u:p@h/db?sslmode=require"),
        ("postgres://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"),
        ("postgresql+psycopg://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
    ],
)
def test_normalize_database_url(raw, expected):
    assert normalize_database_url(raw) == expected


def test_settings_normalizes_database_url():
    s = Settings(database_url="postgres://u:p@h/db", _env_file=None)
    assert s.database_url == "postgresql+psycopg://u:p@h/db"


def test_settings_requires_database_url(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_cors_origin_list_splits_and_trims():
    s = Settings(
        database_url="postgresql://h/db",
        cors_origins=" https://a.app , https://b.app ,",
        _env_file=None,
    )
    assert s.cors_origin_list == ["https://a.app", "https://b.app"]


def test_default_llm_model_is_gpt_5_4_mini(monkeypatch):
    monkeypatch.delenv("OPENROUTER_MODEL", raising=False)
    s = Settings(database_url="postgres://u:p@h/db", _env_file=None)
    assert s.openrouter_model == "openai/gpt-5.4-mini"  # D80


def test_daily_cap_defaults_and_accepts_empty(monkeypatch):
    monkeypatch.delenv("DAILY_UTTERANCE_CAP", raising=False)
    assert Settings(database_url="postgres://u:p@h/db", _env_file=None).daily_utterance_cap == 200
    monkeypatch.setenv("DAILY_UTTERANCE_CAP", "")
    assert Settings(database_url="postgres://u:p@h/db", _env_file=None).daily_utterance_cap == 200
    monkeypatch.setenv("DAILY_UTTERANCE_CAP", "5")
    assert Settings(database_url="postgres://u:p@h/db", _env_file=None).daily_utterance_cap == 5
