from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import AppError
from app.main import create_app


def test_app_error_uses_standard_body(settings):
    app = create_app(settings)

    def boom():
        raise AppError("demo_error", "Lỗi thử nghiệm", 422)

    app.add_api_route("/api/_test/app-error", boom)
    r = TestClient(app).get("/api/_test/app-error")
    assert r.status_code == 422
    assert r.json() == {"code": "demo_error", "message_vi": "Lỗi thử nghiệm"}


def test_unhandled_error_hides_details(settings):
    app = create_app(settings)

    def crash():
        raise RuntimeError("secret internal detail")

    app.add_api_route("/api/_test/crash", crash)
    r = TestClient(app, raise_server_exceptions=False).get("/api/_test/crash")
    assert r.status_code == 500
    assert r.json() == {
        "code": "internal_error",
        "message_vi": "Đã xảy ra lỗi hệ thống. Vui lòng thử lại.",
    }
    assert "secret" not in r.text


def test_unknown_route_uses_standard_body(client):
    r = client.get("/api/does-not-exist")
    assert r.status_code == 404
    assert r.json() == {"code": "not_found", "message_vi": "Không tìm thấy."}


def test_validation_error_uses_standard_body(settings):
    app = create_app(settings)

    def needs_int(n: int):
        return {"n": n}

    app.add_api_route("/api/_test/validate", needs_int)
    r = TestClient(app).get("/api/_test/validate", params={"n": "abc"})
    assert r.status_code == 422
    assert r.json() == {"code": "validation_error", "message_vi": "Dữ liệu gửi lên không hợp lệ."}


def test_request_log_has_no_body_or_query(settings, caplog):
    app = create_app(settings)

    def echo(payload: dict):
        return {"ok": True}

    app.add_api_route("/api/_test/echo", echo, methods=["POST"])
    with caplog.at_level("INFO", logger="app.request"):
        TestClient(app).post("/api/_test/echo?q=Nguyen", json={"text": "LVIDd 48 bí mật"})
    # Only the app's own logger: the httpx test client logs the full URL itself.
    text = " ".join(r.getMessage() for r in caplog.records if r.name == "app.request")
    assert "/api/_test/echo" in text and "200" in text
    assert "bí mật" not in text and "Nguyen" not in text and "q=" not in text


def test_cors_allows_configured_origin():
    s = Settings(database_url="postgresql://h/db", cors_origins="https://demo.app", _env_file=None)
    r = TestClient(create_app(s)).get("/api/does-not-exist", headers={"Origin": "https://demo.app"})
    assert r.headers["access-control-allow-origin"] == "https://demo.app"


def test_cors_allows_preview_origin_by_regex():
    s = Settings(
        database_url="postgresql://h/db",
        cors_origin_regex=r"https://ai-ultrasound-frontend-[a-z0-9-]+\.vercel\.app",
        _env_file=None,
    )
    preview = "https://ai-ultrasound-frontend-git-s0-abc.vercel.app"
    ok = TestClient(create_app(s)).get("/api/does-not-exist", headers={"Origin": preview})
    bad = TestClient(create_app(s)).get(
        "/api/does-not-exist", headers={"Origin": "https://evil.app"}
    )
    assert ok.headers["access-control-allow-origin"] == preview
    assert "access-control-allow-origin" not in bad.headers
