# Implementation plan

Status: DRAFT for approval (2026-12-18). Solo developer, about 7–8 working days (D05). Task status is tracked only in [TASKS.md](TASKS.md). Each slice ends with tests run, actual results reported, and HANDOFF.md updated. Do not remove safety gates to meet the timeline; cut stretch scope instead.

## Slices
| Slice | Days | Goal | Done when |
|---|---|---|---|
| S0 Foundation & deploy spike | 1 | Both apps scaffolded, DB migrations, S3 + Groq + OpenRouter connectivity, both deployed to Vercel | Health endpoint and placeholder page live on Vercel; backend reaches Neon and S3; tests run locally |
| S1 Domain core | 1–2 | Field registry, report model, merge, validation, finalize preconditions (pure Python) | Unit tests for SPEC §5–6 rules pass |
| S2 AI adapters | 2–3 | Groq ASR, OpenRouter extractor, guardrails, prompts, mocks, eval script | Mock tests pass; eval on first fixtures reports numbers |
| S3 API & persistence | 3–4 | Session, utterance, extraction and report endpoints with S3 audio | API tests (mock providers) pass, including idempotency, 409, stale discard, delete |
| S4 Frontend | 4–6 | History, new session, workspace with recorder, report form, autosave | Manual run: dictate → transcript → report → edit works locally with real providers locally with real providers |
| S5 Finalize & DOCX export | 6–7 | Placeholder template, renderer, finalize endpoint, finalize dialog, exports menu | Empty-render equality and golden tests pass; precondition tests pass; finalize & download works; DOCX opens in Word |
| S6 Hardening & demo | 7–8 | Playwright E2E, full evaluation, production deploy, demo script, docs | Evaluation report with denominators; demo run on Vercel; HANDOFF updated |

User task in parallel (days 1–3): record synthetic fixtures ([TESTING.md](TESTING.md) §3).

## Tasks
| ID | Slice | Task | Depends on | Acceptance |
|---|---|---|---|---|
| T01 | S0 | Backend scaffold: FastAPI, pydantic-settings, SQLAlchemy 2, Alembic, pytest, ruff; `/api/health` | — | `pytest` and `ruff check` pass |
| T02 | S0 | Frontend scaffold: Next.js App Router, TS strict, Tailwind, shadcn/ui, Vitest, ESLint; Vietnamese layout shell with synthetic-data banner | — | `npm run build`, `npm test`, `npm run lint` pass |
| T03 | S0 | Local PostgreSQL + Neon; initial migration (ARCHITECTURE §3) | T01 | `alembic upgrade head` on local and Neon |
| T04 | S0 | Deploy spike: two Vercel projects, env vars, CORS; S3 put/get/presign; one Groq and one OpenRouter call from deployed backend | T01–T03 | Live URLs respond; spike notes in HANDOFF; fallback decided if Vercel Python fails |
| T05 | S1 | `config/fields.yaml` + registry loader (all form fields, units, enums, ranges, valve aliases) | T01 | Registry covers every field in SPEC §4.1 |
| T06 | S1 | Report model (`FieldValue`, `ReportState`) and JSON schema | T05 | Round-trip and validation tests |
| T07 | S1 | Merge engine (manual protection, conflicts, value retention, exclusions) | T06 | Tests for every rule in SPEC §5.4 |
| T08 | S1 | Validation warnings and finalize preconditions | T06 | Tests for range, FS mismatch, unit missing, stale version, utterance basis, blank acknowledgement |
| T09 | S2 | `ASRProvider` interface, `MockASR`, `GroqASR` (verbose_json, glossary prompt, no-speech flag) | T01 | Mock tests; one manual real call recorded |
| T10 | S2 | `Extractor` interface, `MockExtractor`, `OpenRouterExtractor` with structured output; prompt v1 | T06 | Mock tests; invalid output handled (F16) |
| T11 | S2 | Guardrails (schema, quote, field binding, unit, negation, verbatim, not assessed) | T05, T06, T10 | Tests in TESTING.md §4 incl. wrong field binding, negation inversion, cm→mm |
| T12 | S2 | Eval script: fixtures → ASR WER, field precision/recall, unsupported values, latency | T09–T11 | Markdown report on available fixtures |
| T13 | S3 | Session endpoints + daily cap | T03, T06 | API tests |
| T14 | S3 | Utterance upload/ASR/retry/toggle/audio URL with S3 store (local store for tests) | T09, T13 | Idempotent seq, failure/retry tests |
| T15 | S3 | Extraction service (snapshot → LLM → guarded short transaction), `extraction_runs`, report PATCH with 409 | T07, T10, T11, T14 | Stale-discard, concurrent manual edit and manual-protection tests |
| T16 | S5 | Finalize endpoint (checks, snapshot, export record) and export download | T08, T15, T22 | Each precondition test; snapshot immutability |
| T17 | S4 | Typed API client from OpenAPI; history and new-session screens | T13 | Vitest + manual check |
| T18 | S4 | Recorder (Space/button, level meter, 60 s auto-stop, error states) + upload queue with retry | T14 | Unit tests for state machine and queue |
| T19 | S4 | Workspace: utterance list with audio, report form with statuses, evidence highlight, autosave on blur/Enter, conflict resolution, rejected-values notice, "not yet updated" banner | T15, T17, T18 | Manual end-to-end run |
| T20 | S5 | Finalize dialog and exports menu ("Bản cũ" labels) | T16, T19 | Manual run; every blocker visible |
| T21 | S5 | Placeholder template `backend/templates/cardiac_report.docx` from the original form (only blanks/boxes replaced) | T05 | Empty-render text equals original form text |
| T22 | S5 | DOCX renderer from snapshot | T21 | Golden tests; file opens in Word |
| T23 | S6 | Playwright E2E with mock providers (happy path, failure paths) | T20 | E2E pass |
| T24 | S6 | Full evaluation with real providers on all fixtures; choose default OpenRouter model (D71) | T12, P07 | Report with raw counts in `docs/` (no audio) |
| T25 | S6 | Production deploy, README, `.env.example`, `backend/AGENTS.md`, `frontend/AGENTS.md`, demo script | all | Demo rehearsed on deployed URL |

## Stretch (only after S6, D27)
Chunked live transcript preview; continuous VAD; voice correction commands; per-browser session isolation.

## Demo script (synthetic)
New session for a fictional patient → dictate image quality and HR 75 → "LVIDd 48 mi li mét, LVIDs 32, EF 62 phần trăm, FS 33" → "LA 35, Ao 30" → "hở van hai lá nhẹ, không tràn dịch màng ngoài tim" → re-dictate LVIDd 50 to show the conflict → "kết luận …" → show PASP stays "Chưa ghi nhận" → resolve conflict → "Hoàn tất & tải DOCX", acknowledge blanks, download → edit a value to show "Đã sửa sau khi xuất" → finalize again and show the old export labelled "Bản cũ". Numbers are fictional.
