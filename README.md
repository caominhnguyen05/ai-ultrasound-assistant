# AI Ultrasound Reporting Assistant

A doctor dictates the findings of a cardiac ultrasound exam. Speech-to-text turns the audio into a transcript, an LLM places what was said into the hospital's report form, and the doctor checks, edits and downloads the finished report as a Word (DOCX) file.

The goal is to remove the typing a doctor does after each scan. The tool does not interpret images, make diagnoses or add anything the doctor did not say.

> **Status: MVP working.** Login, dictation, extraction, correction, DOCX export and session history are built and deployed. The last slice (evaluation and release) is in progress; see [docs/TASKS.md](docs/TASKS.md).

> **Synthetic data only.** This is a demo prototype. It is not clinically validated and must not be used with real patient data. Audio and text are processed by third-party cloud services.

## How it works

1. Sign in (Auth0). Each doctor sees only their own sessions.
2. Create a session and enter synthetic patient details.
3. Press **Space** (or the record button) to start and stop dictating. Each press records one utterance.
4. The transcript of each utterance appears first. The report form then updates with the extracted values, each linked to the words that support it.
5. Correct anything by hand. Values the system could not verify are flagged or listed for review, never filled in silently.
6. Click **"Hoàn tất & tải DOCX"**. A dialog shows conflicts, warnings and blank fields; after you confirm, the filled-in report form downloads.
7. Reopen, search or delete earlier sessions from the history page.

The user interface is in Vietnamese. The report follows a supplied reference form for Vietnamese cardiac ultrasound ([docs/templates/ultrasound_report_template.docx](docs/templates/ultrasound_report_template.docx)); it is not an official Vinmec form.

## Stack

| Part | Technology |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Python, FastAPI, SQLAlchemy, Alembic |
| Login | Auth0; the Next.js server holds the token and proxies `/api` to the backend |
| Database | PostgreSQL (Neon in deployment) |
| Speech-to-text | Groq Whisper `whisper-large-v3` |
| Report extraction | LLM via OpenRouter, with deterministic checks on every extracted value |
| Audio and exports | AWS S3 (local directory in development) |
| Hosting | Frontend on Vercel; backend as a Docker container on Render; database on Neon |

Speech-to-text and LLM providers sit behind interfaces with mock implementations, so tests run offline.

## Repository layout

```
AGENTS.md        Instructions for coding agents (Codex, Claude Code, Copilot, ...)
CLAUDE.md        Imports AGENTS.md for Claude Code
HANDOFF.md       Current state and next steps
docs/            Specification, architecture, plan, decisions, safety rules
frontend/        Next.js app (unit tests in tests/, Playwright in e2e/)
backend/         FastAPI app (Dockerfile, Alembic migrations, scripts)
fixtures/        Synthetic recordings and expected results
.github/         CI for the backend and the frontend
render.yaml      Render Blueprint for the backend
```

## Documentation

| Document | Contents |
|---|---|
| [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) | Problem, goal, scope |
| [docs/SPEC.md](docs/SPEC.md) | MVP specification: flows, screens, requirements, extraction rules |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data model, API, deployment, configuration |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Slices and tasks with acceptance checks |
| [docs/TASKS.md](docs/TASKS.md) | Task status |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decision register |
| [docs/SAFETY.md](docs/SAFETY.md) | Clinical-content and data rules |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and evaluation metrics |
| [docs/GLOSSARY.md](docs/GLOSSARY.md) | Report fields, Vietnamese labels, units |
| [docs/AUTH0_SETUP.md](docs/AUTH0_SETUP.md) | Login setup and where each value goes |

## Getting started

### Prerequisites
Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 22 with npm, PostgreSQL 17 (local), Google Chrome (only for the end-to-end tests), Docker (only to build the backend image).

### Environment files
`.env.example` lists every variable name (never values). Real values live only in git-ignored files or in the hosting dashboards.
- `backend/.env`: `DATABASE_URL`, `TEST_DATABASE_URL`, `AUTH_PROVIDER=disabled`, optionally `CORS_ORIGINS` (e.g. `http://localhost:3000`).
- `frontend/.env.local`: `AUTH_PROVIDER=disabled` and `BACKEND_API_URL=http://localhost:8000` (no Auth0 account needed locally). The browser only calls its own origin; the Next.js route `app/api/[...path]` forwards to `BACKEND_API_URL`.

### Local database
Create a role and two databases (for example `ultrasound_dev` and `ultrasound_test`) in your local PostgreSQL and put their URLs in `backend/.env`:
```
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/ultrasound_dev
TEST_DATABASE_URL=postgresql://<user>:<password>@localhost:5432/ultrasound_test
```

### Backend (in `backend/`)
```
uv venv --python 3.12 .venv
uv pip install -r requirements-dev.txt --python .venv
.venv/Scripts/python -m alembic upgrade head                      # apply migrations
.venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000
.venv/Scripts/python -m pytest                                    # tests (offline, mock providers)
RUN_REAL=1 .venv/Scripts/python -m pytest -m real -s              # opt-in: real Groq/OpenRouter calls on fixtures/synthetic/s1
.venv/Scripts/python -m scripts.export_openapi > ../frontend/openapi.json   # after API changes; then `npm run gen:api` in frontend/
.venv/Scripts/python -m scripts.export_fields                                # after changing the field registry
.venv/Scripts/python -m scripts.eval ../fixtures/synthetic --out ../docs/eval/<date>.md   # real providers, costs money
.venv/Scripts/python -m ruff check . && .venv/Scripts/python -m ruff format --check .
```
On macOS/Linux use `.venv/bin/python`. Health check: `GET http://localhost:8000/api/health`.

### Frontend (in `frontend/`)
```
npm install
npm run dev        # http://localhost:3000
npm test
npm run lint
npm run build
npm run gen:api    # regenerate lib/api/schema.d.ts from openapi.json
npm run e2e        # end-to-end tests, see below
```
If Vitest fails every file with "failed to find the current suite" after a Next build/dev run, delete `.next` and `node_modules/.vite` and rerun.

Local run with mock providers (no keys needed): start the backend with `ASR_PROVIDER=mock LLM_PROVIDER=mock AUDIO_STORE=local` (the defaults) and `npm run dev`; the mock ASR answers every recording with "LVIDd 48 mm, LVIDs 32 mm, EF 62%".

### End-to-end tests
`npm run e2e` (in `frontend/`) starts the frontend and the real backend with mock providers and drives Chrome with a fake microphone. It needs `TEST_DATABASE_URL` (local, with "test" in the name) and **empties that database**. Details: [docs/plans/S6-QA1-e2e.md](docs/plans/S6-QA1-e2e.md). CI runs lint, type checks, unit tests and builds, not the end-to-end tests.

### Backend Docker image (from the repo root)
```
docker build -t ai-ultrasound-backend backend
docker run --rm -p 8000:8000 -e AUTH_PROVIDER=disabled -e DATABASE_URL=postgresql://<user>:<password>@host.docker.internal:5432/ultrasound_dev ai-ultrasound-backend
```

## Deployment

| Part | Service | Notes |
|---|---|---|
| Database | Neon (PostgreSQL, AWS Singapore) | Use the **direct** (non-pooled) connection string. |
| Backend | Render web service from [render.yaml](render.yaml) (Docker, Singapore, free plan) | New → Blueprint → select the repo and branch. Health check path `/api/health`. |
| Frontend | Vercel project with Root Directory `frontend` (Next.js) | Production branch must contain `frontend/`. |

Environment variables per service (values only in the dashboards):
- Render: `ASR_PROVIDER=groq`, `LLM_PROVIDER=openrouter`, `AUTH_PROVIDER=auth0`, `AUDIO_STORE=s3`, `AWS_REGION`, `GROQ_ASR_MODEL`, `OPENROUTER_MODEL` are set in `render.yaml`; secrets `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_S3_BUCKET` are entered in the dashboard; plus `DATABASE_URL` (Neon URL), `CORS_ORIGINS` (the Vercel production URL), `CORS_ORIGIN_REGEX` (matches Vercel preview URLs, e.g. `https://<project>-[a-z0-9-]+-<team>\.vercel\.app`); `LOG_LEVEL=INFO` is set in `render.yaml`.
- Vercel (Production): `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET`, `AUTH0_AUDIENCE`, `APP_BASE_URL`, `BACKEND_API_URL`; Render: `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, and for account management `AUTH0_CLIENT_ID`, `AUTH0_MGMT_CLIENT_ID`, `AUTH0_MGMT_CLIENT_SECRET`. Set them before merging; the full table and the Auth0 dashboard steps are in `docs/AUTH0_SETUP.md`. `NEXT_PUBLIC_API_BASE_URL` is no longer read.

Migrations are run manually, never on container start. With `DATABASE_URL` set to the Neon URL in your shell only (do not save it to a file):
```
cd backend
.venv/Scripts/python -m alembic upgrade head
```
The Render free tier sleeps when idle; the first request can take up to about a minute, and the frontend health check waits up to 60 seconds.

## Disclaimer

This software is a prototype for demonstration. It does not provide medical advice, diagnosis or treatment, and its output must be reviewed by a qualified clinician.
