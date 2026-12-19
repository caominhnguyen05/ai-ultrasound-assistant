# Agent handoff

## Current state (2026-12-18)
Planning complete; **no code yet**. Docs rewritten after the requirements review. SPEC, ARCHITECTURE and IMPLEMENTATION_PLAN are **drafts awaiting user approval** (task P05). Planning docs, README and .gitignore are in the initial git commit.

## Latest update — 2026-12-19 (S0-INFRA1, deployed)
- Task: S0-INFRA1 deployed and verified; remaining: README Deployment section and TESTING.md commands (S0-INFRA1 Step 8).
- URLs:
  - `BACKEND_URL` = https://ai-ultrasound-backend.onrender.com (Render, Docker, free plan, Singapore)
  - `FRONTEND_URL` = https://ai-ultrasound-frontend.vercel.app (Vercel project `ai-ultrasound-frontend`, root `frontend`, Next.js)
  - Vercel preview pattern: `https://ai-ultrasound-frontend-<hash-or-git-branch>-cao-minh-nguyens-projects.vercel.app`; branch alias for this branch: `https://ai-ultrasound-frontend-git-s0-f243a0-cao-minh-nguyens-projects.vercel.app`
  - Database: Neon project `ai-ultrasound`, AWS Singapore, direct (non-pooled) connection; migrated with `alembic upgrade head` → `0001_baseline` (run manually, URL only in a shell variable).
- Configuration (values never recorded here): Render env `DATABASE_URL`, `CORS_ORIGINS` = FRONTEND_URL, `CORS_ORIGIN_REGEX` = `https://ai-ultrasound-frontend-[a-z0-9-]+-cao-minh-nguyens-projects\.vercel\.app`, `LOG_LEVEL=INFO`. Vercel env `NEXT_PUBLIC_API_BASE_URL` = BACKEND_URL (production + preview).
- Verification (2026-12-19): `GET BACKEND_URL/api/health` → `{"status":"ok","db":"ok","version":"0.1.0"}` 200 in 1.2 s (warm). CORS header returned for the production origin, the branch alias and a deployment URL; none for `https://evil.example`. Chrome: production page and a real preview deployment (`…-rg6ybp2rh-…`) both show the synthetic-data banner and `Máy chủ: hoạt động · CSDL: hoạt động`, no console errors.
- Rulings / deviations:
  - Vercel production branch set to `s0-foundation` (default `main` has no `frontend/`; first build failed with NEXT_NO_VERSION). **Switch it back to `main` after merging S0.** Deployments were triggered through the Vercel API from `s0-foundation`, not by a push.
  - Render Blueprint deploys the branch chosen in the UI (`branch:` line removed from `render.yaml` in commit 0f22548). After merge, make sure the Render service tracks `main`.
  - Not yet measured: free-tier wake-up time after 15 min idle (plan Step 7); Edge browser check.
- Open items: set up Vercel 2FA (prompt postponed, deadline 2027-01-20); GitHub app for Render has access to all repos (consider limiting).

## Earlier update — 2026-12-19 (S0-INFRA1, in progress)
- Done: `backend/Dockerfile`, `backend/.dockerignore`, `render.yaml` (commit on `s0-foundation`). Local image verified: build OK; DB up → `{"status":"ok","db":"ok","version":"0.1.0"} 200`; DB down → `degraded`/`error` 503 in 0.04 s; `whoami` → `appuser`; image has no `tests`, `.venv`, `.env`.
- Ruling: `render.yaml` uses `dockerfilePath: ./backend/Dockerfile` + `dockerContext: ./backend` with no `rootDir`, so all paths are unambiguously repo-root relative (plan used `rootDir: backend`). Branch in file is `main`; the first Blueprint deploy selects `s0-foundation` in the Render UI. Cost if wrong: re-point one field.
- Docker build warns `JSONArgsRecommended` for the shell-form CMD; intentional so `$PORT` expands.
- Remaining (user accounts): Neon DB + migration, Render Blueprint, Vercel project, CORS, verification, README Deployment section.

## Earlier update — 2026-12-19 (S0-UI1)
- Task: S0-UI1 DONE on branch `s0-foundation`.
- Files: `frontend/` (create-next-app scaffold, shadcn init + `badge`, `alert`, Vitest config, `lib/config.ts`, `lib/api/health.ts`, `components/layout/{app-header,synthetic-banner,health-indicator}.tsx`, `app/layout.tsx`, `app/page.tsx`, `tests/*`), `frontend/AGENTS.md`.
- Verification: `npm test` → 3 files, 13 tests passed; `npm run lint` → clean; `npm run build` → success (strict TS); manual in Chrome with local backend + `CORS_ORIGINS=http://localhost:3000`: banner shown, `Máy chủ: hoạt động · CSDL: hoạt động`, no console errors; backend stopped and reloaded → `Không kết nối được máy chủ`.
- Rulings: (1) banner uses shadcn `Alert` with `role="note"` and amber classes instead of a hand-made strip, per the user's instruction to use only shadcn/ui components (adds `alert` component). (2) Dependency pins to resolve npm peer conflicts: `@types/node` ^22 (scaffold had ^20, vitest 5 needs >=22), `vite` ^7 + `@vitejs/plugin-react` ^5 (v6 requires Babel 8 RC, conflicts with shadcn's Babel 7). (3) Plan's timeout test typed the mock's first argument as `string`, which fails the strict build type-check; changed to `RequestInfo | URL`. Cost if wrong: none functional.
- Note: shadcn init (base-nova style) uses the `cn` npm package (shadcn-ui/cn) for `lib/utils.ts`.
- Next: S0-INFRA1 (Docker, Render, Neon, Vercel) needs P06 accounts; S0-INFRA2 needs provider keys.

## Earlier update — 2026-12-19 (S0-BE2)
- Task: S0-BE2 DONE on branch `s0-foundation`.
- Files: `backend/app/storage/db.py`, `app/main.py` (engine + lifespan), `app/api/routes/health.py` (DB check, 503 when down), `backend/alembic*` (baseline `0001_baseline`), `tests/api/test_health_db.py`, `tests/conftest.py` (`db_settings`), requirements (sqlalchemy, alembic, psycopg).
- Local DB: PostgreSQL 17 on localhost:5432; role `ultrasound`, databases `ultrasound_dev` and `ultrasound_test`, created by the user running a setup SQL script (superuser password never shared). Credentials only in git-ignored `backend/.env`.
- Verification: `pytest -v` → 15 passed, 0 skipped; `alembic upgrade head` → `Running upgrade  -> 0001_baseline`; `select version_num from alembic_version` → `0001_baseline`; ruff check/format clean. DB-down health returns 503 `db: error` in about 2 s.
- Next: S0-UI1 (Next.js frontend).

## Earlier update — 2026-12-19 (S0-BE1)
- Task: S0-BE1 DONE on branch `s0-foundation` (Task 1 of `docs/plans/S0-foundation.md`). P05 approved by user.
- Files: `backend/` (requirements, pyproject, `app/core/{config,errors,logging}.py`, `app/api/routes/health.py`, `app/main.py`, tests), `.env.example` (names only), `backend/AGENTS.md`.
- Verification: `.venv/Scripts/python -m pytest -v` → 14 passed; `ruff check .` and `ruff format --check .` → clean; manual uvicorn run: `GET /api/health` → `{"status":"ok","version":"0.1.0"} 200`, unknown route → standard 404 body.
- Ruling: `test_request_log_has_no_body_or_query` filters caplog to logger `app.request`, because the httpx test client logs the full URL (with query) itself; the app's own log was correct. Cost if wrong: none (test-only).
- Next: S0-BE2 (SQLAlchemy/Alembic, DB health), then S0-UI1.

## Previous update — 2026-12-18
- Tasks: P01–P04 DONE; P05 (approval), P06 (accounts/keys), P07 (synthetic fixtures) NOT STARTED; all S0–S6 tasks NOT STARTED. See `docs/TASKS.md`.
- Changes:
  - Rewrote `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TASKS.md`, `docs/DECISIONS.md` (renumbered), `docs/GLOSSARY.md`, `docs/SAFETY.md`, `docs/TESTING.md`.
  - Deleted `docs/REQUIREMENTS.md` (content merged into `docs/SPEC.md`).
  - Reference form now at `docs/templates/ultrasound_report_template.docx` (moved by user).
  - Previous drafts backed up outside the repo (assistant scratchpad, temporary).
- Key decisions: Next.js on Vercel; FastAPI in Docker on Render (D13); PostgreSQL; S3 audio; Groq `whisper-large-v3`; OpenRouter LLM; push-to-talk, transcript first then LLM; transcript not editable; DOCX only; no auth on demo link; record only what the doctor says. Full list in `docs/DECISIONS.md`.
- Revision after external review (same day), all accepted by user:
  - Guardrails now check field–value binding, negation and verbatim text; failing candidates are rejected individually and shown to the doctor; unverifiable bindings become `uncertain` (D43). Values not reconfirmed by a re-run are retained with a warning (D44).
  - Report records `utterance_basis`; finalize requires it to match the included utterances (D45). No DB lock during provider calls (D46).
  - Approval step, save button and review screen removed: single "Hoàn tất & tải DOCX" dialog (D47); autosave on blur/Enter (D48).
  - Report stored as one overwritten row with `version`; exports keep full snapshots; LLM calls logged in `extraction_runs` (D49). Old exports downloadable, labelled "Bản cũ" (D59).
  - Implementation plan restructured into vertical slices S0–S6 with layer-tagged tasks (INFRA/AI/BE/UI/QA), each independently verifiable; S1 is a thin end-to-end thread (record → transcript → 3 fields) deployed by day 3.
- Verification: documentation only; no tests exist. Cross-doc search confirmed no remaining references to the removed approval/revision model.
- Environment notes (read-only check): Windows 11, Python 3.12.5, Node 22.14, local PostgreSQL 17 on PATH, ffmpeg not installed (not needed: Groq accepts webm).

## Next agent action
1. Wait for user approval of `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md` (P05). Apply requested changes first.
2. Start S0 (S0-BE1, S0-BE2, S0-UI1, then S0-INFRA1/2). Follow `docs/plans/S0-foundation.md`.
3. Ask the user for P06 (keys configured as env vars, never pasted into files) before any real provider call.

## Open decisions
D70 (clinical validation, unresolved for MVP), D71 (default OpenRouter model, chosen in S6-AI1). ASSUMED items listed in `docs/SPEC.md` §8 may still be changed by the user.

## Update template (after each task)
- Task ID / status:
- Changes / files:
- Verification commands and actual results:
- Decisions and approval status:
- Remaining blockers / next task:
- Evaluation results, model ids and dates (if applicable):
