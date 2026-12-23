# Architecture

Status: DRAFT for approval with [SPEC.md](SPEC.md) (updated 2026-12-18). Decisions: [DECISIONS.md](DECISIONS.md).

## 1. Overview
```mermaid
flowchart LR
  subgraph Browser [Browser: Next.js app on Vercel]
    R[Recorder\nMediaRecorder webm] --> Q[Upload queue]
    UI[Report form + finalize dialog]
  end
  subgraph API [FastAPI in Docker on Render]
    U[POST utterance] --> S3[(S3 audio)]
    U --> ASR[ASRProvider\nGroq whisper-large-v3 / Mock]
    X[POST extract] --> LLM[Extractor\nOpenRouter / Mock]
    LLM --> G[Guardrails] --> M[Merge + validation] --> DB[(PostgreSQL / Neon)]
    F[POST finalize] --> D[DOCX renderer] --> S3
  end
  Q --> U
  U -- transcript --> UI
  UI --> X
  X -- updated report --> UI
  UI --> F
```
Fixed, deterministic pipeline: no agent framework. ASR and LLM are behind interfaces with mock implementations.

## 2. Repository layout
```
ai-ultrasound-assistant/
├── AGENTS.md  CLAUDE.md  HANDOFF.md  README.md  .env.example  render.yaml (Render blueprint for the backend)
├── docs/                          specs and decisions; docs/templates/ = original form (never modified)
├── frontend/                      Next.js App Router + TypeScript + Tailwind + shadcn/ui
│   ├── app/
│   │   ├── sessions/page.tsx              history
│   │   ├── sessions/new/page.tsx          patient info
│   │   └── sessions/[id]/page.tsx         workspace (dictation, report form, finalize dialog, exports)
│   ├── components/{recorder,utterances,report-form,finalize,exports,layout,ui}/
│   ├── lib/api/                   typed client generated from FastAPI OpenAPI (openapi-typescript)
│   ├── lib/recorder/              MediaRecorder wrapper, upload queue
│   └── tests/                     Vitest unit tests; e2e/ Playwright against backend with mock providers
├── backend/
│   ├── app/
│   │   ├── main.py                FastAPI app, CORS, error handlers
│   │   ├── api/routes/            sessions.py, utterances.py, report.py, extraction.py, exports.py
│   │   ├── domain/                pure logic, no I/O
│   │   │   ├── fields.py          field registry loaded from config/fields.yaml
│   │   │   ├── report.py          Pydantic report model (FieldValue, ReportState)
│   │   │   ├── merge.py           guarded candidates + latest state → new state
│   │   │   ├── validation.py      warnings (range, FS mismatch, unit, binding, not reconfirmed)
│   │   │   └── finalize.py        finalize preconditions, snapshot export (D83)
│   │   ├── ai/
│   │   │   ├── asr/               base.py (ASRProvider), groq.py, mock.py
│   │   │   ├── extract/           base.py (Extractor), openrouter.py, mock.py, output_schema.py
│   │   │   ├── prompts/           extract_v2.md, whisper_prompt.txt
│   │   │   └── guardrails.py      evidence checks: schema, quote, binding, unit, options, verbatim (D72)
│   │   ├── services/extraction.py run procedure (snapshot → LLM → guardrails → short transaction)
│   │   ├── export/docx_renderer.py  export/filename.py (download name, D83)
│   │   ├── storage/               db.py, models.py (SQLAlchemy 2), repositories.py, audio_store.py (S3 / local)
│   │   └── core/                  config.py (pydantic-settings), logging.py, errors.py
│   ├── config/fields.yaml         fields mirroring the template rows: types, units, options,
│   │                              field names, plausibility ranges (D72)
│   ├── templates/cardiac_report.docx   placeholder copy of the reference form
│   ├── scripts/build_template.py     rebuilds the placeholder copy from the reference
│   ├── alembic/
│   ├── Dockerfile  .dockerignore
│   └── tests/{unit,api,golden}/
├── fixtures/synthetic/            user-recorded audio + expected outputs (synthetic only)
└── scripts/eval/                  ASR/extraction evaluation on fixtures
```

## 3. Data model (PostgreSQL)
The report is overwritten in place with a version counter (D49). History needed by the MVP is kept only where it is used: export snapshots and extraction runs.

| Table | Key columns |
|---|---|
| `sessions` | id (uuid), created_at, owner_sub (Auth0 `sub` of the creating doctor, D90; NULL only for sessions created before D90), patient_name, patient_code (copies for the history list only), search_key (normalised name and code for search, D86), deleted_at (unused: deletes are hard) |
| `utterances` | id, session_id, seq (unique per session), audio_key, mime, duration_ms, asr_status (`pending`/`done`/`failed`), asr_text, asr_meta (jsonb: segments, no_speech_prob, model), included (bool), no_speech_flag, error_code, extract_status (`pending`/`done`/`failed`, D69), extract_result (jsonb: guardrail-checked accepted and rejected candidates), created_at |
| `reports` | session_id (PK), version (int), state (jsonb: Section I, exam date, all fields), utterance_basis (uuid[], sorted), exported_version (int, null), updated_at |
| `exports` | id, session_id, version, snapshot (jsonb, full state), file_key (S3 key `sessions/{sid}/exports/{eid}.docx`, ids only), created_at |
| `extraction_runs` | one row per LLM call (D69): id, session_id, basis (uuid[], the one utterance sent), base_version, result_version (null unless applied), outcome (`applied`/`discarded_stale`/`failed_provider`/`failed_schema`), raw_output (jsonb), rejected (jsonb), model, prompt_version, latency_ms, created_at |
| `usage_counters` | day (date, Vietnam), utterance_count (daily cap, D18, D86) |
| `accounts` | id, auth0_sub (unique), email (unique, lower case), name, search_key, status (`active`/`locked`), created_at, last_login_at (issue time of the newest access token) (D108) |
| `admin_actions` | id, created_at, actor_sub, account_id, action (`create`/`rename`/`resend_email`/`lock`/`unlock`); append-only, no old or new values (D108) |

- Session status is derived from `reports.version` and `exported_version` (SPEC §4).
- `sessions.patient_*` copies are updated together with Section I edits in the same transaction.
- Deleting a session removes all rows and S3 objects (D58).

## 4. API
Errors use `{code, message_vi}` with proper HTTP status. Writes that change the report carry `expected_version` and return 409 when stale.

Ownership (D90): every `/api/sessions/{id}/...` route loads the session through `get_session_row(..., owner_sub=...)`, which answers 404 `session_not_found` for another doctor's session, a session without an owner, or a missing one; the list and search return only the caller's sessions. The owner is the token's `sub` (`current_owner` in `app/api/deps.py`).

Accounts (D108): `current_user` also asks `AccountGate` whether the token's `sub` has an active row in `accounts`; if not, every route except `/api/health` answers 403 `account_locked` or `account_not_registered`. The gate uses its own short database session, so routes can still open their transaction. `/api/admin/*` also needs `manage:accounts` in the token's `permissions` (403 `admin_required`).

| Method & path | Purpose |
|---|---|
| `POST /api/sessions` | Create with patient info + synthetic confirmation; creates report v1 |
| `GET /api/sessions?q=&page=&limit=` | Paged history as `{ items, total, page, limit }`, with derived status and accent-insensitive search (D86, D87) |
| `GET /api/sessions/{id}` | Session, utterances, report, exports |
| `DELETE /api/sessions/{id}` | 204; deletes audio and export objects, then all rows; 502 `delete_storage_failed` retains database rows so object deletion can be retried (D86) |
| `POST /api/sessions/{id}/utterances` | multipart `seq`, `audio`; store audio, run ASR, return utterance (idempotent on seq) |
| `POST /api/sessions/{id}/utterances/{uid}/retry` | Retry failed ASR from stored audio. The two-minute attempt lease in `asr_meta` allows recovery after interruption. |
| `PATCH /api/sessions/{id}/utterances/{uid}` | `{included, expected_version}` rebuilds from stored results and returns `SessionDetail` (D24, D69) |
| `GET /api/sessions/{id}/utterances/{uid}/audio` | Presigned S3 URL |
| `POST /api/sessions/{id}/extract` | Run extraction (SPEC §5.1); returns report, rejected candidates and run outcome |
| `PATCH /api/sessions/{id}/report` | `{expected_version, changes[]}`: manual edits (incl. Section I) and conflict resolution |
| `POST /api/sessions/{id}/finalize` | `{expected_version, blank_fields_acknowledged}`; checks SPEC §6, creates export, returns download URL |
| `GET /api/sessions/{id}/exports/{eid}` | 307 to a presigned S3 URL (300 s, attachment filename, D83) for any export of the session; local storage streams the file |
| `GET /api/me` | Name, email, `is_admin` and `can_use_sessions` of the caller. Session routes refuse an admin with 403 `admin_no_sessions` (D109) |
| `GET, POST /api/admin/accounts` | Paged list with search; create (Auth0 user, app account, password email). `email_sent` and `already_in_auth0` tell what happened |
| `PATCH /api/admin/accounts/{id}`, `POST .../lock`, `/unlock`, `/resend-email` | Rename (Auth0 first), lock and unlock (app only), send the password email again |
| `GET /api/admin/overview`, `GET /api/admin/actions` | Usage numbers of the last 30 Vietnam days; paged action log |

## 5. AI components and concurrency
**ASR (Groq).** `POST /openai/v1/audio/transcriptions`, model `GROQ_ASR_MODEL` (default `whisper-large-v3`), `language=vi`, `response_format=verbose_json`, `temperature=0`, `prompt` = abbreviation glossary (≤ 224 tokens). Request/response only. Upload webm directly (no ffmpeg). Store segments and `no_speech_prob` for F06.

**Extractor (OpenRouter).** Chat completion with JSON-schema structured output; model `OPENROUTER_MODEL`; prompt versioned in `ai/prompts/`; temperature 0; timeout and one retry on transport errors only. Data-retention routing preference verified in the S0 provider spike (S0-INFRA2).

**Guardrails and merge** are deterministic (`ai/guardrails.py`, `domain/merge.py`) and are the main test focus (SPEC §5.3–5.4).

**Manual edits (D76–D78).** `ReportState.notes` holds manual Section III notes. Each protected field keeps the accepted quotes reviewed at edit time in `reviewed`, separate from dictated `evidence`. `reviewed_rejections` tracks only rejections already covered by that edit. Report changes (`patient`, `note`, `set`, `clear`, `not_assessed`, `resolve`) are validated as one batch. Deploy the S3 reader before allowing writes with non-null conflicts. S2 readers only accept null conflicts.

**Concurrency (D46).** No transaction or row lock is held while calling Groq or OpenRouter. Extraction reads a snapshot, calls the LLM, then takes a short `SELECT … FOR UPDATE` on `reports` to re-check the included utterance set and merge against the latest state. Manual edits use `expected_version`. Finalize runs its checks and the export insert in one short transaction; DOCX rendering and S3 upload happen before commit with the snapshot already fixed, and a failed upload aborts the transaction.

## 6. Deployment
| Part | Where | Notes |
|---|---|---|
| Frontend | Vercel project (root `frontend/`) | Auth0 session cookie; a same-origin proxy `/api/*` adds the access token and forwards to `BACKEND_API_URL` (D88, D89) |
| Accounts | Auth0 (sign-in, passwords, password email) | Management API through a machine-to-machine application, called by `app/auth/directory.py`; without its settings the app runs but cannot change accounts (D108) |
| Backend | Render web service, Docker (`backend/Dockerfile`), Singapore region, defined in `render.yaml`; health check `/api/health` | Long-running uvicorn process; normal DB connection pool. Free tier sleeps when idle (first request can take up to about a minute); paid always-on instance for demos (D13). The same image runs anywhere Docker runs. |
| Database | Neon PostgreSQL (Singapore) | Alembic migrations run explicitly (not on container start); local dev uses local PostgreSQL |
| Audio/exports | AWS S3 bucket, private, SSE enabled | IAM user limited to the bucket; short-lived presigned GET URLs |

## 7. Configuration (`.env.example`, names only)
`DATABASE_URL`, `ASR_PROVIDER` (`groq`/`mock`), `GROQ_API_KEY`, `GROQ_ASR_MODEL`, `LLM_PROVIDER` (`openrouter`/`mock`), `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AUDIO_STORE` (`s3`/`local`), `MAX_UTTERANCE_SECONDS` (60), `DAILY_UTTERANCE_CAP`, `AUTH0_MGMT_CLIENT_ID`, `AUTH0_MGMT_CLIENT_SECRET`, `CORS_ORIGINS`, `AUTH_PROVIDER` (`auth0`/`disabled`, default `auth0`), `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`; frontend: `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET`, `APP_BASE_URL`, `BACKEND_API_URL` (replaces `NEXT_PUBLIC_API_BASE_URL`). Where each value goes in production: `docs/AUTH0_SETUP.md`.

## 8. Key technical risks
| Risk | Mitigation |
|---|---|
| Whisper mishears Vietnamese/abbreviations | Glossary prompt; evidence per field; manual edit; evaluation on fixtures |
| Whisper hallucinates on silence | `no_speech_prob` flag, excluded by default (F06) |
| LLM binds a value to the wrong field or puts a statement in the wrong row | Evidence guardrails (quote, binding, unit, options, verbatim text); rejected values shown; uncertain values flagged; doctor review at finalize (D72) |
| LLM non-determinism drops earlier values on re-run | Each utterance is extracted once and its result stored (D69) |
| Report exported without reflecting the newest utterance | Utterance basis check at finalize (D45) |
| Render free-tier sleep makes the first request slow | 60 s client timeout on health check; always-on instance for demos (D13) |
| DOCX placeholders break layout | Placeholder copy + empty-render equality test |
| Public link misuse/cost | Spending limits + daily cap (D18) |
