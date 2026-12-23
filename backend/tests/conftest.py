import os

# Every test runs without Auth0 unless it opts in (the real default is "auth0", fail closed).
os.environ["AUTH_PROVIDER"] = "disabled"

import pytest
from dotenv import dotenv_values
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def settings() -> Settings:
    return Settings(database_url="postgresql+psycopg://u:p@127.0.0.1:1/none", _env_file=None)


@pytest.fixture
def client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings), raise_server_exceptions=False)


@pytest.fixture
def db_settings() -> Settings:
    """Settings for the local test database; skipped when TEST_DATABASE_URL is not set."""
    url = os.environ.get("TEST_DATABASE_URL") or dotenv_values(".env").get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL not set")
    return Settings(database_url=url, _env_file=None)


@pytest.fixture(scope="session")
def migrated_db_url() -> str:
    """Apply all migrations to TEST_DATABASE_URL once per test run."""
    import subprocess
    import sys

    url = os.environ.get("TEST_DATABASE_URL") or dotenv_values(".env").get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL not set")
    env = {**os.environ, "DATABASE_URL": url}
    done = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        env=env,
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stderr[-500:]
    return url


@pytest.fixture
def db_app(migrated_db_url: str):
    """App over the migrated test database with empty tables."""
    from sqlalchemy import text

    settings = Settings(database_url=migrated_db_url, _env_file=None)
    app = create_app(settings)
    with app.state.engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE extraction_runs, utterances, reports, sessions, usage_counters,"
                " admin_actions, accounts CASCADE"
            )
        )
    return app


@pytest.fixture
def db_client(db_app) -> TestClient:
    return TestClient(db_app, raise_server_exceptions=False)
