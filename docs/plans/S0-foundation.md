# S0 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the FastAPI backend and Next.js frontend, deploy the backend as a Docker container on Render with a Neon database and the frontend on Vercel, and prove S3, Groq and OpenRouter are reachable — ending with a production page that shows backend and database health.

**Architecture:** Backend is a FastAPI app built by a factory (`create_app`) with typed settings, a uniform error format, content-free request logging, SQLAlchemy 2 + Alembic, and a `/api/health` endpoint that checks the database. It ships as a Docker image described by `backend/Dockerfile` and deployed by the Render blueprint `render.yaml`. Frontend is a Next.js App Router app with a Vietnamese layout shell (header, synthetic-data banner) and a client-side health indicator, deployed on Vercel. A standalone spike script exercises the cloud providers.

**Tech Stack:** Python 3.12, FastAPI, uvicorn, pydantic-settings, SQLAlchemy 2, Alembic, psycopg 3, pytest, ruff, uv, Docker · Node 22, Next.js (App Router), TypeScript strict, Tailwind CSS, shadcn/ui, Vitest + Testing Library · Render, Vercel, Neon PostgreSQL, AWS S3, Groq, OpenRouter.

**Spec:** [docs/IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) §3 S0, [docs/ARCHITECTURE.md](../ARCHITECTURE.md) §2, §6, §7, [docs/DECISIONS.md](../DECISIONS.md) D13, [docs/SPEC.md](../SPEC.md) §2 (banner) and §7 (N03, N06, N07), [docs/SAFETY.md](../SAFETY.md) §5.

## Global Constraints

- Work on branch `s0-foundation` created from `main`; never commit to `main` directly.
- Python 3.12; Node.js 22; npm. Backend dependencies are only those listed in Tasks 1, 2 and 5; ask before adding any other.
- Error responses always have the body `{"code": "<snake_case>", "message_vi": "<Vietnamese text>"}`.
- Request logs contain only method, route path (no query string), status code and duration in ms — never request/response bodies, transcript text, field values or patient data.
- Secrets only in environment variables (local shell, `backend/.env`, `frontend/.env.local`, Render and Vercel dashboards). Those files are git-ignored; `.env.example` lists names only. `render.yaml` declares secret variables with `sync: false` and never contains values.
- All user-facing text is Vietnamese and uses the exact strings in this plan. Synthetic-data banner text, verbatim: `Bản demo – chỉ dùng dữ liệu giả lập. Không nhập thông tin người bệnh thật.`
- Default tests run offline. Database tests use a local PostgreSQL database given by `TEST_DATABASE_URL`.
- Regions: Render service, Neon project and S3 bucket all in Singapore (`singapore` / `aws-ap-southeast-1` / `ap-southeast-1`).
- Migrations run explicitly with `alembic upgrade head`, never automatically on container start.
- Never modify `docs/templates/ultrasound_report_template.docx`.
- After each task: update its row in `docs/TASKS.md` and add an entry to `HANDOFF.md` using its update template (commands run and actual results).

## Review Focus

- Neon gives `postgresql://…?sslmode=require` (or `postgres://`) URLs; SQLAlchemy needs the psycopg driver → settings must normalize the scheme and keep the query string. Test in Task 1.
- Database down or unreachable → `/api/health` must answer quickly with 503 and `db: "error"`, not hang. Test in Task 2 (refused port, 5 s connect timeout).
- An unhandled exception must not leak exception text or stack trace in the response body. Test in Task 1.
- Vercel preview deployments have changing URLs → CORS must accept them through a configured regex, not only the fixed production origin. Test in Task 1.
- Render free tier sleeps when idle and the first request can take up to about a minute → the frontend health check waits up to 60 s and shows "checking" meanwhile instead of reporting the server as down; backend unreachable, non-JSON response or unset `NEXT_PUBLIC_API_BASE_URL` still show a Vietnamese status instead of crashing. Tests in Task 3.

---

### Task 1: Backend skeleton — settings, errors, logging, health

**Files:**
- Create: `backend/requirements.txt`, `backend/requirements-dev.txt`, `backend/pyproject.toml` (ruff + pytest config only)
- Create: `backend/app/__init__.py`, `backend/app/main.py`, `backend/app/core/__init__.py`, `backend/app/core/config.py`, `backend/app/core/errors.py`, `backend/app/core/logging.py`, `backend/app/api/__init__.py`, `backend/app/api/routes/__init__.py`, `backend/app/api/routes/health.py`
- Create: `backend/tests/__init__.py`, `backend/tests/conftest.py`, `backend/tests/unit/test_config.py`, `backend/tests/api/test_health.py`, `backend/tests/api/test_errors.py`
- Modify: `.env.example`, `backend/AGENTS.md`, `.gitignore` (ensure `backend/.env` and `frontend/.env.local` are covered)

**Interfaces:**
- Produces:
  - `app.core.config.Settings(BaseSettings)` with fields `database_url: str` (required), `cors_origins: str = ""`, `cors_origin_regex: str = ""`, `log_level: str = "INFO"`, `app_version: str = "0.1.0"`; property `cors_origin_list -> list[str]`; reads `backend/.env` (`env_file=".env"`).
  - `app.core.config.normalize_database_url(url: str) -> str`.
  - `app.core.config.get_settings() -> Settings` (cached).
  - `app.core.errors.AppError(Exception)` with `__init__(self, code: str, message_vi: str, status_code: int = 400)`; `register_error_handlers(app: FastAPI) -> None`.
  - `app.core.logging.configure_logging(level: str) -> None`; request-logging middleware installed by `create_app`, logger name `app.request`.
  - `app.main.create_app(settings: Settings | None = None) -> FastAPI` (factory only; no module-level `app`). Stores settings on `app.state.settings`. Run with `uvicorn app.main:create_app --factory`.
  - `GET /api/health` → 200 `{"status": "ok", "version": "0.1.0"}` (Task 2 adds `db`).

- [ ] **Step 1: Create branch and environment**

Run (repo root): `git switch -c s0-foundation`; then in `backend/`: `uv venv --python 3.12 .venv` and create the requirement files:
`requirements.txt`: `fastapi>=0.115`, `uvicorn[standard]>=0.30`, `pydantic-settings>=2.4`, `python-multipart>=0.0.9`.
`requirements-dev.txt`: `-r requirements.txt`, `pytest>=8`, `httpx>=0.27`, `ruff>=0.6`.
Run: `uv pip install -r requirements-dev.txt --python .venv` → install succeeds.
`pyproject.toml`: ruff `target-version = "py312"`, `line-length = 100`, lint select `E,F,I,B,UP`; pytest `testpaths = ["tests"]`, `pythonpath = ["."]`.

- [ ] **Step 2: Write failing config tests** (`tests/unit/test_config.py`)

```python
@pytest.mark.parametrize("raw,expected", [
    ("postgresql://u:p@h/db?sslmode=require", "postgresql+psycopg://u:p@h/db?sslmode=require"),
    ("postgres://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"),
    ("postgresql+psycopg://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
])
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
    s = Settings(database_url="postgresql://h/db", cors_origins=" https://a.app , https://b.app ,", _env_file=None)
    assert s.cors_origin_list == ["https://a.app", "https://b.app"]
```

- [ ] **Step 3: Run and verify failure**

Run (in `backend/`): `.venv/Scripts/python -m pytest tests/unit/test_config.py -v` → FAIL (ImportError: `app.core.config`).

- [ ] **Step 4: Implement `app/core/config.py`**

`normalize_database_url`: replace a leading `postgres://` or `postgresql://` with `postgresql+psycopg://`; leave any other scheme and the rest of the URL unchanged. Apply it with a `field_validator("database_url")`. `get_settings` uses `functools.lru_cache`.

- [ ] **Step 5: Run config tests** — `.venv/Scripts/python -m pytest tests/unit/test_config.py -v` → 6 passed.

- [ ] **Step 6: Write failing API tests** (`tests/conftest.py`, `tests/api/test_health.py`, `tests/api/test_errors.py`)

`conftest.py` provides fixture `settings` → `Settings(database_url="postgresql+psycopg://u:p@127.0.0.1:1/none", _env_file=None)` and fixture `client(settings)` → `TestClient(create_app(settings), raise_server_exceptions=False)`.

```python
def test_health_ok(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["version"] == "0.1.0"

def test_app_error_uses_standard_body(settings):
    app = create_app(settings)
    def boom(): raise AppError("demo_error", "Lỗi thử nghiệm", 422)
    app.add_api_route("/api/_test/app-error", boom)
    r = TestClient(app).get("/api/_test/app-error")
    assert r.status_code == 422
    assert r.json() == {"code": "demo_error", "message_vi": "Lỗi thử nghiệm"}

def test_unhandled_error_hides_details(settings):
    app = create_app(settings)
    def crash(): raise RuntimeError("secret internal detail")
    app.add_api_route("/api/_test/crash", crash)
    r = TestClient(app, raise_server_exceptions=False).get("/api/_test/crash")
    assert r.status_code == 500
    assert r.json() == {"code": "internal_error", "message_vi": "Đã xảy ra lỗi hệ thống. Vui lòng thử lại."}
    assert "secret" not in r.text

def test_unknown_route_uses_standard_body(client):
    r = client.get("/api/does-not-exist")
    assert r.status_code == 404
    assert r.json() == {"code": "not_found", "message_vi": "Không tìm thấy."}

def test_validation_error_uses_standard_body(settings):
    app = create_app(settings)
    def needs_int(n: int): return {"n": n}
    app.add_api_route("/api/_test/validate", needs_int)
    r = TestClient(app).get("/api/_test/validate", params={"n": "abc"})
    assert r.status_code == 422
    assert r.json() == {"code": "validation_error", "message_vi": "Dữ liệu gửi lên không hợp lệ."}

def test_request_log_has_no_body_or_query(settings, caplog):
    app = create_app(settings)
    def echo(payload: dict): return {"ok": True}
    app.add_api_route("/api/_test/echo", echo, methods=["POST"])
    with caplog.at_level("INFO", logger="app.request"):
        TestClient(app).post("/api/_test/echo?q=Nguyen", json={"text": "LVIDd 48 bí mật"})
    assert "/api/_test/echo" in caplog.text and "200" in caplog.text
    assert "bí mật" not in caplog.text and "Nguyen" not in caplog.text

def test_cors_allows_configured_origin():
    s = Settings(database_url="postgresql://h/db", cors_origins="https://demo.app", _env_file=None)
    r = TestClient(create_app(s)).get("/api/does-not-exist", headers={"Origin": "https://demo.app"})
    assert r.headers["access-control-allow-origin"] == "https://demo.app"

def test_cors_allows_preview_origin_by_regex():
    s = Settings(database_url="postgresql://h/db",
                 cors_origin_regex=r"https://ai-ultrasound-frontend-[a-z0-9-]+\.vercel\.app", _env_file=None)
    ok = TestClient(create_app(s)).get("/api/does-not-exist",
                                       headers={"Origin": "https://ai-ultrasound-frontend-git-s0-abc.vercel.app"})
    bad = TestClient(create_app(s)).get("/api/does-not-exist", headers={"Origin": "https://evil.app"})
    assert ok.headers["access-control-allow-origin"] == "https://ai-ultrasound-frontend-git-s0-abc.vercel.app"
    assert "access-control-allow-origin" not in bad.headers
```

- [ ] **Step 7: Run and verify failure** — `.venv/Scripts/python -m pytest tests/api -v` → FAIL (ImportError: `app.main`).

- [ ] **Step 8: Implement errors, logging, health router and `create_app`**

`register_error_handlers` maps `AppError` → its code/status; Starlette `HTTPException` 404 → `not_found` / "Không tìm thấy."; other `HTTPException` → `http_error` with its status and "Yêu cầu không hợp lệ."; `RequestValidationError` → 422 `validation_error`; any other `Exception` → 500 `internal_error` (log the exception type name only). Request logging is an HTTP middleware logging `method path status duration_ms` using `request.url.path`. `create_app` calls `configure_logging`, adds `CORSMiddleware` with `allow_origins=settings.cors_origin_list`, `allow_origin_regex=settings.cors_origin_regex or None`, `allow_methods=["*"]`, `allow_headers=["*"]`, registers handlers and includes the health router.

- [ ] **Step 9: Run all tests and lint**

Run: `.venv/Scripts/python -m pytest -v` → 14 passed.
Run: `.venv/Scripts/python -m ruff check . && .venv/Scripts/python -m ruff format --check .` → no errors.

- [ ] **Step 10: Manual run**

Create `backend/.env` with `DATABASE_URL=postgresql://localhost/placeholder`. Run: `.venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000`; `curl http://localhost:8000/api/health` → `{"status":"ok","version":"0.1.0"}`.

- [ ] **Step 11: Documentation**

`.env.example` (repo root), names only, one comment line each saying where it is used. Backend: `DATABASE_URL`, `TEST_DATABASE_URL`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `LOG_LEVEL`, `ASR_PROVIDER`, `GROQ_API_KEY`, `GROQ_ASR_MODEL`, `LLM_PROVIDER`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `AUDIO_STORE`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `MAX_UTTERANCE_SECONDS`, `DAILY_UTTERANCE_CAP`. Frontend: `NEXT_PUBLIC_API_BASE_URL`. `backend/AGENTS.md`: setup (`uv venv`, `uv pip install`), run (`uvicorn app.main:create_app --factory`), test, lint/format commands, layout rules from ARCHITECTURE §2, the error and logging conventions above.

- [ ] **Step 12: Commit**

```bash
git add backend .env.example .gitignore
git commit -m "Add FastAPI skeleton with settings, error format, request logging and health"
```

### Task 2: Database wiring — SQLAlchemy, Alembic, health DB check

**Files:**
- Modify: `backend/requirements.txt` (add `sqlalchemy>=2.0.30`, `alembic>=1.13`, `psycopg[binary]>=3.2`), `backend/app/api/routes/health.py`, `backend/app/main.py`, `backend/tests/conftest.py`, `backend/tests/api/test_health.py`
- Create: `backend/app/storage/__init__.py`, `backend/app/storage/db.py`, `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/script.py.mako`, `backend/alembic/versions/0001_baseline.py`, `backend/tests/api/test_health_db.py`

**Interfaces:**
- Consumes: `Settings`, `create_app` (Task 1).
- Produces:
  - `app.storage.db.Base(DeclarativeBase)` — metadata target for Alembic; models come in S1.
  - `app.storage.db.create_db_engine(database_url: str) -> Engine` — `pool_pre_ping=True`, `pool_size=5`, `max_overflow=5`, `connect_args={"connect_timeout": 5}`.
  - `app.storage.db.check_database(engine: Engine) -> bool` — runs `SELECT 1`, returns False on any `SQLAlchemyError`.
  - `create_app` stores the engine on `app.state.engine` and disposes it on shutdown (lifespan).
  - `GET /api/health` → 200 `{"status": "ok", "db": "ok", "version": "0.1.0"}`, or 503 `{"status": "degraded", "db": "error", "version": "0.1.0"}`.
  - Alembic revision id `0001_baseline` (empty `upgrade`/`downgrade`); `alembic/env.py` reads the URL from `get_settings().database_url` and sets `target_metadata = Base.metadata`.

- [ ] **Step 1: Install and prepare a local test database**

Run: `uv pip install -r requirements-dev.txt --python .venv`. Create local databases `ultrasound_dev` and `ultrasound_test` (`createdb -U postgres ultrasound_dev`, `createdb -U postgres ultrasound_test`). In `backend/.env`: `DATABASE_URL=postgresql://<user>:<password>@localhost:5432/ultrasound_dev` and `TEST_DATABASE_URL=postgresql://<user>:<password>@localhost:5432/ultrasound_test`.

- [ ] **Step 2: Write failing tests**

Add to `conftest.py` a fixture `db_settings` that reads `TEST_DATABASE_URL` (env or `backend/.env`) and calls `pytest.skip("TEST_DATABASE_URL not set")` when absent. Move `test_health_ok` from `test_health.py` into `test_health_db.py` as below (with the unreachable `settings` fixture health is now 503).

```python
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
```

- [ ] **Step 3: Run and verify failure** — `.venv/Scripts/python -m pytest tests/api/test_health_db.py -v` → FAIL (no `db` key).

- [ ] **Step 4: Implement `app/storage/db.py`, wire into `create_app` and the health route**

- [ ] **Step 5: Run tests with the local database** — `.venv/Scripts/python -m pytest -v` → all passed, **0 skipped**.

- [ ] **Step 6: Alembic baseline**

Run `.venv/Scripts/python -m alembic init alembic`, edit `env.py` as in Interfaces, add revision `0001_baseline` with empty bodies. Run: `.venv/Scripts/python -m alembic upgrade head` → `Running upgrade  -> 0001_baseline`; `psql -d ultrasound_dev -c "select version_num from alembic_version"` → `0001_baseline`.

- [ ] **Step 7: Lint, docs, commit**

Run ruff check/format → clean. Add migration commands to `backend/AGENTS.md`.

```bash
git add backend
git commit -m "Add SQLAlchemy engine, Alembic baseline and database health check"
```

### Task 3: Frontend scaffold — layout shell, banner, health indicator

**Files:**
- Delete then recreate: `frontend/AGENTS.md` (the empty placeholder blocks the scaffolder)
- Create (scaffolded): `frontend/` via create-next-app; shadcn/ui init + `badge` component
- Create: `frontend/lib/config.ts`, `frontend/lib/api/health.ts`, `frontend/components/layout/app-header.tsx`, `frontend/components/layout/synthetic-banner.tsx`, `frontend/components/layout/health-indicator.tsx`, `frontend/vitest.config.mts`, `frontend/vitest.setup.ts`, `frontend/tests/health.test.ts`, `frontend/tests/health-indicator.test.tsx`, `frontend/tests/layout.test.tsx`
- Modify: `frontend/app/layout.tsx`, `frontend/app/page.tsx`, `frontend/package.json` (scripts `test`, `test:watch`)

**Interfaces:**
- Consumes: `GET {base}/api/health` contract from Task 2.
- Produces:
  - `getApiBaseUrl(): string | null` in `lib/config.ts` — trimmed `process.env.NEXT_PUBLIC_API_BASE_URL`, trailing `/` removed, `null` when empty.
  - `type HealthResult = { kind: "ok" } | { kind: "db_error" } | { kind: "unreachable" }` and `fetchHealth(baseUrl: string, fetchImpl: typeof fetch = fetch, timeoutMs = 60_000): Promise<HealthResult>` in `lib/api/health.ts` — aborts after `timeoutMs` (covers a sleeping Render free instance); 200 with `db: "ok"` → ok; 503 with `db: "error"` → db_error; anything else (network error, timeout, other status, invalid JSON) → unreachable.
  - `<HealthIndicator baseUrl={string | null} fetchImpl?={typeof fetch} />` (client component).
  - `<AppHeader />`, `<SyntheticBanner />` rendered by `app/layout.tsx` on every page.

Exact Vietnamese strings:
| Use | Text |
|---|---|
| Header title / page metadata title | `Trợ lý báo cáo siêu âm tim` |
| Banner | `Bản demo – chỉ dùng dữ liệu giả lập. Không nhập thông tin người bệnh thật.` |
| Checking (also while a sleeping server wakes) | `Đang kiểm tra kết nối… (lần đầu có thể mất đến 1 phút)` |
| ok | `Máy chủ: hoạt động · CSDL: hoạt động` |
| db_error | `Máy chủ: hoạt động · CSDL: lỗi` |
| unreachable | `Không kết nối được máy chủ` |
| baseUrl null | `Chưa cấu hình địa chỉ máy chủ` |

- [ ] **Step 1: Scaffold**

Delete empty `frontend/AGENTS.md`. Run (repo root): `npx create-next-app@latest frontend --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --yes`. Then in `frontend/`: `npx shadcn@latest init` (defaults), `npx shadcn@latest add badge`, `npm i -D vitest @vitejs/plugin-react vite-tsconfig-paths jsdom @testing-library/react @testing-library/jest-dom`.
Expected: `npm run build` succeeds on the untouched scaffold; `tsconfig.json` has `"strict": true`.

- [ ] **Step 2: Configure Vitest**

`vitest.config.mts`: plugins `react()`, `tsconfigPaths()`; `test.environment = "jsdom"`, `setupFiles = ["./vitest.setup.ts"]` (imports `@testing-library/jest-dom/vitest`). Scripts: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 3: Write failing tests**

`tests/health.test.ts`:
```ts
const res = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

it("maps 200 db ok to ok", async () => {
  const f = vi.fn(() => res(200, { status: "ok", db: "ok", version: "0.1.0" }));
  expect(await fetchHealth("https://api.test", f)).toEqual({ kind: "ok" });
  expect(f).toHaveBeenCalledWith("https://api.test/api/health", expect.anything());
});
it("maps 503 db error to db_error", async () => {
  const f = vi.fn(() => res(503, { status: "degraded", db: "error", version: "0.1.0" }));
  expect(await fetchHealth("https://api.test", f)).toEqual({ kind: "db_error" });
});
it.each([
  ["network error", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["500", () => res(500, { code: "internal_error" })],
  ["non-JSON", () => Promise.resolve(new Response("<html>", { status: 200 }))],
])("maps %s to unreachable", async (_, impl) => {
  expect(await fetchHealth("https://api.test", vi.fn(impl))).toEqual({ kind: "unreachable" });
});
it("maps timeout to unreachable", async () => {
  const hang = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) =>
    init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
  expect(await fetchHealth("https://api.test", hang, 20)).toEqual({ kind: "unreachable" });
});
it("getApiBaseUrl strips trailing slash and treats blank as null", () => {
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", " https://api.test/ ");
  expect(getApiBaseUrl()).toBe("https://api.test");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
  expect(getApiBaseUrl()).toBeNull();
});
```
`tests/health-indicator.test.tsx`: renders the checking text first, then each of the ok / db_error / unreachable strings for the corresponding mocked `fetchImpl`; renders `Chưa cấu hình địa chỉ máy chủ` and never calls fetch when `baseUrl` is null.
`tests/layout.test.tsx`: `<SyntheticBanner />` renders the exact banner text; `<AppHeader />` renders the exact title.

- [ ] **Step 4: Run and verify failure** — `npm test` → FAIL (modules not found).

- [ ] **Step 5: Implement** `lib/config.ts`, `lib/api/health.ts`, the three components (indicator uses shadcn `Badge`; banner is a full-width amber strip with `role="note"`), and use them in `app/layout.tsx` (`<html lang="vi">`, Inter via `next/font/google` with subsets `["latin", "vietnamese"]`, metadata title as above). `app/page.tsx` shows the title and `<HealthIndicator baseUrl={getApiBaseUrl()} />`.

- [ ] **Step 6: Verify**

Run: `npm test` → all passed; `npm run lint` → no errors; `npm run build` → success.
Manual: backend running locally (Task 2) with `CORS_ORIGINS=http://localhost:3000`; `frontend/.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`; `npm run dev`; page shows the banner and `Máy chủ: hoạt động · CSDL: hoạt động`. Stop the backend and reload → `Không kết nối được máy chủ`.

- [ ] **Step 7: `frontend/AGENTS.md` and commit**

Write `frontend/AGENTS.md`: commands (dev, build, lint, test), folder rules (ARCHITECTURE §2), "all UI text Vietnamese", env var `NEXT_PUBLIC_API_BASE_URL`. If create-next-app generated its own agent guidance, keep its Next.js-specific notes below ours.

```bash
git add frontend
git commit -m "Add Next.js app shell with synthetic-data banner and health indicator"
```

### Task 4: Docker image, Render + Neon backend, Vercel frontend

Steps marked **[User]** need the user's accounts; the agent prepares everything else and verifies.

**Files:**
- Create: `backend/Dockerfile`, `backend/.dockerignore`, `render.yaml` (repo root)
- Modify: `README.md` (Getting started + Deployment), `docs/TESTING.md` §1 (commands), `HANDOFF.md`

**Interfaces:**
- Consumes: `create_app` factory (Task 1), migrations (Task 2), frontend `NEXT_PUBLIC_API_BASE_URL` (Task 3).
- Produces:
  - Docker image that listens on `0.0.0.0:$PORT` (default `8000`), runs as a non-root user, contains `app/`, `alembic/`, `alembic.ini` and runtime dependencies only (no tests, no `.venv`, no `.env`).
  - Render blueprint `render.yaml`: one web service `ai-ultrasound-backend`, `runtime: docker`, `rootDir: backend`, `dockerfilePath: ./Dockerfile`, `region: singapore`, `plan: free`, `healthCheckPath: /api/health`, `autoDeploy: true`, branch `main`; env vars `DATABASE_URL`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX` with `sync: false`; `LOG_LEVEL=INFO`. Field names follow Render's Blueprint spec — check them against Render's documentation while writing the file.
  - `BACKEND_URL` (Render) and `FRONTEND_URL` (Vercel) recorded in HANDOFF.

- [ ] **Step 1: Write the Dockerfile and `.dockerignore`**

Base image `python:3.12-slim`; `PYTHONDONTWRITEBYTECODE=1`, `PYTHONUNBUFFERED=1`; install `requirements.txt` with `pip install --no-cache-dir`; copy `app`, `alembic`, `alembic.ini`; create and switch to a non-root user; `EXPOSE 8000`; command (shell form so `$PORT` expands): `uvicorn app.main:create_app --factory --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips="*"`. `.dockerignore`: `.venv`, `tests`, `__pycache__`, `*.pyc`, `.env`, `.pytest_cache`, `.ruff_cache`.

- [ ] **Step 2: Build and run the image locally**

Start Docker Desktop. Run (repo root): `docker build -t ai-ultrasound-backend backend` → build succeeds.
Run: `docker run --rm -p 8000:8000 -e DATABASE_URL=postgresql://<user>:<password>@host.docker.internal:5432/ultrasound_dev ai-ultrasound-backend` and `curl -s -w " %{http_code}\n" http://localhost:8000/api/health` → `{"status":"ok","db":"ok","version":"0.1.0"} 200`.
Run again with `-e DATABASE_URL=postgresql://u:p@host.docker.internal:1/x` → `{"status":"degraded","db":"error","version":"0.1.0"} 503` within 6 s.
Run: `docker run --rm ai-ultrasound-backend whoami` → not `root`. `docker run --rm ai-ultrasound-backend ls -a` → no `tests`, `.venv` or `.env`.

- [ ] **Step 3: Write `render.yaml`, commit, push**

```bash
git add backend/Dockerfile backend/.dockerignore render.yaml
git commit -m "Add backend Docker image and Render blueprint"
git push -u origin s0-foundation
```

- [ ] **Step 4: [User] Create Neon and migrate**

Create a Neon project in region AWS Singapore; copy its connection string. Agent runs (in `backend/`, with `DATABASE_URL` set to the Neon URL in the shell only, not saved to a file): `.venv/Scripts/python -m alembic upgrade head` → `Running upgrade  -> 0001_baseline`.

- [ ] **Step 5: [User] Create the Vercel frontend project**

Import the GitHub repo in Vercel with Root Directory `frontend` (Next.js). Set `NEXT_PUBLIC_API_BASE_URL` after Step 6 gives the backend URL, then redeploy. Note the production URL and the preview URL pattern (`https://<project>-git-<branch>-<team>.vercel.app`).

- [ ] **Step 6: [User] Create the Render service from the blueprint**

In Render: New → Blueprint → select the repo (blueprint branch `s0-foundation` for this first deploy; switch to `main` after merge). Fill the `sync: false` variables: `DATABASE_URL` = Neon URL, `CORS_ORIGINS` = Vercel production URL, `CORS_ORIGIN_REGEX` = regex matching this project's Vercel preview URLs (e.g. `https://ai-ultrasound-frontend-[a-z0-9-]+\.vercel\.app`, adjusted to the real project/team names). Deploy.
Expected: Render build log shows the Docker build; service status "Live"; Render health check passes.

- [ ] **Step 7: Verify the deployment**

Run: `curl -s -w "\n%{http_code} %{time_total}s\n" $BACKEND_URL/api/health` twice → `{"status":"ok","db":"ok","version":"0.1.0"}` and `200` both times; record both `time_total` values. After at least 15 minutes idle, call once more and record the wake-up time (free tier sleep).
Open `$FRONTEND_URL` in Chrome and Edge → banner and `Máy chủ: hoạt động · CSDL: hoạt động`; no CORS errors in the console. Open a Vercel preview deployment of this branch → same result (regex CORS).

- [ ] **Step 8: Docs and commit**

README "Getting started": prerequisites (Python 3.12, uv, Node 22, PostgreSQL, Docker), backend setup/run/test, frontend setup/run/test, env files, migration command, running the Docker image locally. README "Deployment": Render blueprint, Neon, Vercel, env vars per service, manual migration step, free-tier sleep note. `docs/TESTING.md` §1: exact test/lint commands from Tasks 1–3. `HANDOFF.md`: URLs, timings, any deviation.

```bash
git add README.md docs HANDOFF.md
git commit -m "Document setup and deployment on Render, Neon and Vercel"
```

### Task 5: Provider spike — S3, Groq, OpenRouter

**Files:**
- Create: `scripts/spike/provider_spike.py`, `scripts/spike/README.md`
- Modify: `backend/requirements.txt` (add `boto3>=1.34`; move `httpx>=0.27` from dev to runtime — both are needed in S1)
- Input (user-recorded, synthetic, committed): `fixtures/synthetic/spike/utt01.<webm|m4a|wav>` saying "LVIDd 48 mi li mét, LVIDs 32 mi li mét, EF 62 phần trăm".

**Interfaces:**
- Consumes: env vars `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GROQ_API_KEY`, `GROQ_ASR_MODEL` (default `whisper-large-v3`), `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`.
- Produces: CLI `python scripts/spike/provider_spike.py --audio <path> [--only s3|groq|openrouter]` printing a Markdown report to stdout; exit code 0 when every selected check passed, 1 otherwise. Never prints keys or full presigned URLs (only that one was generated and its expiry). Internally one function per check returning `CheckResult(name: str, ok: bool, lines: list[str])`.

Checks:
| Check | Calls | Report lines |
|---|---|---|
| S3 | put `spike/<uuid>.txt` with `ServerSideEncryption="AES256"`, get it back, presigned GET (300 s) fetched with httpx, delete | pass/fail per operation, latency ms |
| Groq | `POST https://api.groq.com/openai/v1/audio/transcriptions` multipart: `file`, `model`, `language=vi`, `response_format=verbose_json`, `temperature=0`, `prompt="LVIDd, LVIDs, EF, LVEF, FS, LA, Ao, RV, PASP, mm, cm, phần trăm, mmHg"` | status, latency ms, audio duration, transcript text (synthetic), max `no_speech_prob` |
| OpenRouter | `POST https://openrouter.ai/api/v1/chat/completions`, `temperature=0`, system prompt asking to extract `{field, value, unit, quote}` items from `"LVIDd 48 mm, LVIDs 32 mm, EF 62%"`, `response_format` = `{"type": "json_schema", "json_schema": {"name": "spike_extraction", "strict": true, "schema": …}}` (object with an `items` array of objects with those four required properties). First attempt adds `"provider": {"zdr": true}`; if rejected, report the error and retry once without it | status, latency ms, model returned, schema parse ok, parsed items, ZDR accepted yes/no |

- [ ] **Step 1: [User] Provide keys and the audio sample**

Set the env vars in the shell (never in a committed file) and add the audio sample. S3 bucket: region `ap-southeast-1`, private, SSE on, IAM user limited to that bucket. OpenRouter key with a spending limit.

- [ ] **Step 2: Implement the script** with `argparse`, `httpx` (timeout 60 s) and `boto3`.

- [ ] **Step 3: Run**

Run (repo root): `backend/.venv/Scripts/python scripts/spike/provider_spike.py --audio fixtures/synthetic/spike/utt01.m4a`
Expected: exit code 0; S3 all pass; Groq transcript contains "LVIDd", "48", "LVIDs", "32"; OpenRouter output parses with 3 items matching the input. Record any failure as-is.

- [ ] **Step 4: Record and commit**

Paste the report into `HANDOFF.md` (S0-INFRA2 entry) with date and model ids. Record in `docs/DECISIONS.md` (D16 row) whether ZDR routing was accepted. `scripts/spike/README.md`: purpose, env vars, command.

```bash
git add scripts/spike fixtures/synthetic/spike backend/requirements.txt HANDOFF.md docs/DECISIONS.md
git commit -m "Add provider spike script and record S0 provider results"
```

### Finish S0

- [ ] `docs/TASKS.md`: S0-BE1 = Task 1, S0-BE2 = Task 2, S0-UI1 = Task 3, S0-INFRA1 = Task 4, S0-INFRA2 = Task 5 — all `DONE` with evidence.
- [ ] `HANDOFF.md`: S0 summary, URLs, timings, open issues.
- [ ] Push `s0-foundation` and ask the user whether to open a pull request into `main`. After merge, point the Render blueprint and Vercel production branch at `main`.
