"""The numbers on the admin overview page."""

import uuid
from datetime import UTC, datetime, time, timedelta

import pytest

from app.storage.models import (
    ExportRow,
    ExtractionRunRow,
    SessionRow,
    UsageCounterRow,
    UtteranceRow,
)
from app.storage.repositories import VN_TZ, today_vn
from tests.auth_helpers import add_account

URL = "/api/admin/overview"


def start():
    """00:00 Vietnam time, 29 days before today."""
    return datetime.combine(today_vn() - timedelta(days=29), time.min, VN_TZ)


@pytest.fixture
def add(db_app):
    def _add(*rows):
        with db_app.state.session_factory() as db:
            for row in rows:
                db.add(row)
                db.flush()
            db.commit()

    return _add


def session(created_at=None):
    return SessionRow(
        id=uuid.uuid4(),
        patient_name="N",
        patient_code="1",
        created_at=created_at or datetime.now(UTC),
    )


def utterance(s, seq, status, at=None):
    return UtteranceRow(
        session_id=s.id,
        seq=seq,
        audio_key="k",
        mime="audio/webm",
        asr_status=status,
        created_at=at or datetime.now(UTC),
    )


def run(s, outcome, at=None):
    return ExtractionRunRow(
        session_id=s.id,
        base_version=1,
        outcome=outcome,
        model="m",
        prompt_version="p",
        latency_ms=1,
        created_at=at or datetime.now(UTC),
    )


def export(s, at=None):
    return ExportRow(
        session_id=s.id, version=1, snapshot={}, file_key="k", created_at=at or datetime.now(UTC)
    )


def test_empty_database_gives_zeros(db_client):
    assert db_client.get(URL).json() == {
        "active_accounts": 0,
        "locked_accounts": 0,
        "utterances_today": 0,
        "daily_cap": 200,
        "sessions_30d": 0,
        "exports_30d": 0,
        "asr": {"failed": 0, "total": 0},
        "extraction": {"failed": 0, "total": 0},
    }


def test_overview_counts(db_client, db_app, add):
    db_app.state.settings.daily_utterance_cap = 50
    add_account(db_app, "auth0|1")
    add_account(db_app, "auth0|2")
    add_account(db_app, "auth0|3", status="locked")
    s = session()
    add(s, session())
    add(*(utterance(s, i, x) for i, x in enumerate(["done", "done", "failed", "pending"], 1)))
    add(*(run(s, x) for x in ["applied", "applied", "failed_provider", "failed_schema"]))
    add(export(s), UsageCounterRow(day=today_vn(), utterance_count=7))
    add(UsageCounterRow(day=today_vn() - timedelta(days=1), utterance_count=9))
    assert db_client.get(URL).json() == {
        "active_accounts": 2,
        "locked_accounts": 1,
        "utterances_today": 7,
        "daily_cap": 50,
        "sessions_30d": 2,
        "exports_30d": 1,
        "asr": {"failed": 1, "total": 3},
        "extraction": {"failed": 2, "total": 4},
    }


def test_window_starts_at_vietnam_midnight(db_client, add):
    inside, outside = start(), start() - timedelta(seconds=1)
    s = session(inside)
    add(s, session(outside))
    add(utterance(s, 1, "failed", inside), utterance(s, 2, "failed", outside))
    add(run(s, "failed_schema", inside), run(s, "failed_schema", outside))
    add(export(s, inside), export(s, outside))
    body = db_client.get(URL).json()
    assert (body["sessions_30d"], body["exports_30d"]) == (1, 1)
    assert (body["asr"]["total"], body["extraction"]["total"]) == (1, 1)
