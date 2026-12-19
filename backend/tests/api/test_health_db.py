import time

from fastapi.testclient import TestClient

from app.main import create_app


def test_health_reports_db_ok(db_settings):
    r = TestClient(create_app(db_settings)).get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "db": "ok", "version": "0.1.0"}


def test_health_reports_db_error_fast(settings):  # settings points at 127.0.0.1:1
    started = time.monotonic()
    r = TestClient(create_app(settings)).get("/api/health")
    assert r.status_code == 503
    assert r.json() == {"status": "degraded", "db": "error", "version": "0.1.0"}
    assert time.monotonic() - started < 6
