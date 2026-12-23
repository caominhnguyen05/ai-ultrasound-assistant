"""Backend for the Playwright tests: the real app with mock providers. Never deployed.

Run from backend/: python -m tests.e2e.server
"""

import os
import subprocess
import sys
import tempfile

import uvicorn
from dotenv import dotenv_values
from pydantic import BaseModel
from sqlalchemy import make_url, text

from app.ai.extract.mock import MockExtractor
from app.core.config import Settings, normalize_database_url
from app.main import create_app

PORT = 8766


class SwitchableExtractor:
    """The mock extractor, made to fail on request."""

    model_name = "mock"
    fail = False

    def extract(self, utterances, registry):
        return MockExtractor(fail_kind="provider" if self.fail else None).extract(
            utterances, registry
        )


class ExtractorSwitch(BaseModel):
    fail: bool


def database_url() -> str:
    url = os.environ.get("TEST_DATABASE_URL") or dotenv_values(".env").get("TEST_DATABASE_URL")
    if not url:
        sys.exit("TEST_DATABASE_URL is not set")
    parsed = make_url(normalize_database_url(url))
    # This server empties the database, so it only accepts a local test database.
    if parsed.host not in ("localhost", "127.0.0.1") or "test" not in (parsed.database or ""):
        sys.exit("TEST_DATABASE_URL must be a local database with 'test' in its name")
    return url


def main() -> None:
    url = database_url()
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        env={**os.environ, "DATABASE_URL": url},
        check=True,
    )
    with tempfile.TemporaryDirectory() as audio_dir:
        app = create_app(
            Settings(
                database_url=url,
                asr_provider="mock",
                llm_provider="mock",
                audio_store="local",
                audio_local_dir=audio_dir,
                auth_provider="disabled",
                _env_file=None,
            )
        )
        with app.state.engine.begin() as conn:
            conn.execute(
                text(
                    "TRUNCATE extraction_runs, utterances, reports, sessions, usage_counters,"
                    " admin_actions, accounts CASCADE"
                )
            )
        extractor = app.state.extractor = SwitchableExtractor()

        @app.post("/__e2e/extractor")
        def switch(body: ExtractorSwitch) -> ExtractorSwitch:
            extractor.fail = body.fail
            return body

        uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
