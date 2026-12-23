# Backend agent notes

FastAPI app built by the factory `app.main:create_app` (no module-level `app`). Layout follows `docs/ARCHITECTURE.md` §2: `app/core` (config, errors, logging), `app/api/routes` (routers, mounted under `/api`), `app/auth` (token, account gate, Auth0 directory), `app/services`, `app/domain` (field registry, report, merge), `app/ai` (providers, prompts, guardrails), `app/storage` (database, audio), `app/export` (DOCX). `tests/e2e/server.py` is the backend for the frontend's Playwright run.

## Commands (run in `backend/`, Windows paths)
- Setup: `uv venv --python 3.12 .venv` then `uv pip install -r requirements-dev.txt --python .venv`
- Run: `.venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000` (needs `backend/.env` with `DATABASE_URL`)
- Test: `.venv/Scripts/python -m pytest`
- Lint/format: `.venv/Scripts/python -m ruff check .` and `.venv/Scripts/python -m ruff format --check .`
- Migrate: `.venv/Scripts/python -m alembic upgrade head` (uses `DATABASE_URL`; run explicitly, never on container start)
- New migration: `.venv/Scripts/python -m alembic revision -m "<message>"`
- DB tests need `TEST_DATABASE_URL` in `backend/.env`; without it they are skipped. They empty that database.
- After API changes: `python -m scripts.export_openapi > ../frontend/openapi.json`; after field registry changes: `python -m scripts.export_fields`. CI fails when either is stale.
- Real providers (costs money, ask first): `RUN_REAL=1 ... pytest -m real`, `python -m scripts.eval`.

## Conventions
- Error body is always `{"code": "<snake_case>", "message_vi": "<Vietnamese>"}`; raise `AppError(code, message_vi, status)`. Unhandled exceptions return `internal_error` with no detail.
- Request logs contain only method, path (no query string), status and duration. Never log bodies, transcript text, field values or patient data.
- Secrets via environment only; `.env` is git-ignored; `.env.example` holds names.
- Default tests run offline with mocks. Ask before adding dependencies beyond those in the S0 plan.
