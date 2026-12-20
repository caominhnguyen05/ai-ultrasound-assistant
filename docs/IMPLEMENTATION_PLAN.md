# Implementation plan

Status: DRAFT for approval (restructured 2026-12-18 into vertical slices). Solo developer, about 8 working days (D05). Task status is tracked only in [TASKS.md](TASKS.md).

## 1. Approach
- **Vertical slices.** Each slice delivers one user-visible capability end to end (UI → API → AI → database) and ends with a working, deployed demo of that capability. Slice 1 is a thin end-to-end thread so the riskiest parts (hosting and cloud credentials, Vietnamese ASR quality, LLM field binding) are tested on day 2–3, not at the end.
- **Layered tasks inside a slice.** Every task belongs to exactly one layer and has its own verification that does not require the other layers to be finished:

| Layer | Scope | Verified by |
|---|---|---|
| **INFRA** | Tooling, deployment, cloud resources, credentials | Commands and live URLs |
| **AI** | ASR and LLM adapters, prompts, field registry, guardrails, evaluation | Unit tests with recorded/hand-written provider responses; opt-in real calls; eval script. No API or UI needed |
| **BE** | Domain logic, database, API endpoints, storage | pytest (unit + API) with `MockASR`, `MockExtractor`, local audio store. No real providers or UI needed |
| **UI** | Next.js screens and client logic | Vitest for client logic; manual check in Chrome against the local backend running mock providers |
| **QA** | End-to-end check of the slice with real providers on the deployed app | Scripted manual scenario + recorded results in HANDOFF |

- **Contract first.** In each slice the BE task that adds an endpoint defines its request/response models first; the UI uses the generated TypeScript types. UI work can start as soon as the endpoint returns mock data.
- **Definition of done for a task:** its verification passes, results are recorded in HANDOFF.md, TASKS.md is updated. A slice is done when its QA task passes.
- Do not remove safety gates to meet the timeline; cut S5/S6 polish scope first.

## 2. Slices overview
| Slice | Days | Capability delivered | Demo at end of slice |
|---|---|---|---|
| **S0** Foundation | 1 | Both apps scaffolded and deployed; providers reachable | Deployed page shows "Máy chủ: hoạt động · CSDL: hoạt động" |
| **S1** Thin thread | 2–3 | Record → transcript → LVIDd/LVIDs/EF filled with evidence | Dictate "LVIDd 48 mm, LVIDs 32, EF 62%" on the production URL and see the three fields |
| **S2** Full report extraction | 3–4 | All form fields, full guardrails and merge rules, evidence playback | A full synthetic case fills the whole form; rejected values listed |
| **S3** Doctor corrections | 5 | Manual edit with autosave, conflicts, exclude/retry utterances, failure recovery | Fix a value, resolve a conflict, exclude a bad utterance |
| **S4** Finalize & DOCX | 6 | Finalize dialog, preconditions, DOCX from snapshot, export history | Download a filled DOCX that matches the form layout |
| **S5** Session history | 7 | History list, search, delete, daily cap | Reopen an earlier session, delete one |
| **S6** Polish & release | 8 | UI polish, E2E tests, evaluation, production release | Full demo script on the production URL |

User tasks in parallel: P06 accounts/keys before S0-INFRA1; P07 fixtures — at least 3 utterances before S1-AI1, full set before S2-AI4.

## 3. Tasks
Format: ID = slice + layer + number. "Depends on" lists only hard dependencies.

### S0 — Foundation (day 1)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S0-BE1 | BE | FastAPI scaffold: pydantic-settings, error format `{code, message_vi}`, logging without content, `/api/health`; pytest + ruff | — | `pytest`, `ruff check` pass; `GET /api/health` returns ok locally |
| S0-BE2 | BE | SQLAlchemy 2 + Alembic setup, empty baseline migration, DB check in `/api/health` | S0-BE1 | `alembic upgrade head` on local PostgreSQL; health shows `db: ok` |
| S0-UI1 | UI | Next.js App Router + TS strict + Tailwind + shadcn/ui + Vitest + ESLint; Vietnamese layout shell with synthetic-data banner; page showing backend health | — | `npm run build`, `npm test`, `npm run lint` pass; page renders banner and health status |
| S0-INFRA1 | INFRA | Dockerize backend; deploy backend to Render (`render.yaml`), database on Neon, frontend on Vercel; env vars; CORS for production and preview URLs | S0-BE2, S0-UI1, P06 | Docker image builds and runs locally; production page shows backend and DB healthy in Chrome and Edge |
| S0-INFRA2 | INFRA | Provider spike script (`scripts/spike/`): S3 put/get/presign; Groq transcription of one synthetic webm; OpenRouter call with JSON-schema output; check zero-data-retention option | P06 | Script output recorded in HANDOFF (latency, model ids, any limits found) |

### S1 — Thin end-to-end thread (days 2–3)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S1-AI1 | AI | `ASRProvider` interface, `MockASR`, `GroqASR` (`language=vi`, `verbose_json`, glossary prompt, no-speech probability) | S0-BE1 | Unit tests with recorded Groq responses; opt-in real call on 3 fixtures prints transcripts |
| S1-AI2 | AI | `config/fields.yaml` for `lvidd`, `lvids`, `lvef`; registry loader; `Extractor` interface, `MockExtractor`, `OpenRouterExtractor`, prompt v1, output JSON schema | S0-BE1 | Unit tests; opt-in real call on a fixed transcript returns schema-valid candidates |
| S1-AI3 | AI | Guardrails v1: schema, quote exists, numeric field binding, unit presence | S1-AI2 | Unit tests: `lvids=48` from "LVIDd 48 mm, LVIDs 32 mm" rejected; `lvids=32` passes; invented quote rejected |
| S1-BE1 | BE | Migration: `sessions`, `utterances`, `reports`, `extraction_runs`; endpoints `POST/GET /sessions`, `GET /sessions/{id}`; report v1 created with Section I and exam date | S0-BE2 | API tests |
| S1-BE2 | BE | Audio store (local + S3); `POST /utterances` (idempotent `seq`, store audio, ASR, save transcript) | S1-BE1, S1-AI1 | API tests with `MockASR`: transcript returned, same `seq` twice → one utterance, ASR error → `failed` |
| S1-BE3 | BE | Extraction service v1: snapshot → extractor → guardrails → short transaction; simple merge (set dictated value + evidence); `version`, `utterance_basis`, `extraction_runs`; `POST /extract` | S1-BE2, S1-AI3 | API tests with `MockExtractor`: version increments, basis recorded, rejected candidates returned, provider error leaves report unchanged |
| S1-UI1 | UI | Typed API client from OpenAPI; new-session page (all Section I fields, required name/ID, synthetic confirmation); workspace page skeleton | S1-BE1 | Manual: create session against local backend; Vitest for form validation |
| S1-UI2 | UI | Recorder: Space/button toggle, input level, 60 s auto-stop, microphone errors; sequential upload queue with retry | S1-BE2 | Vitest for recorder state machine and queue; manual recording in Chrome and Edge with `MockASR` |
| S1-UI3 | UI | Utterance list (transcript, status) and minimal report panel for the 3 fields with evidence quote; calls `/extract` after each transcript | S1-BE3, S1-UI2 | Manual with mock providers: transcript appears first, then fields |
| S1-QA1 | QA | Deploy and run the thin thread with real Groq/OpenRouter/S3 | all S1 | Dictation of the S1 sentence fills 3 fields correctly on production; latency p50 recorded. **Gate:** adjust model/prompt/hosting before S2 if it fails |

### S2 — Full report extraction (days 3–4)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S2-AI1 | AI | Full `fields.yaml`: all fields of SPEC §4.1, units, options, ranges, field names; mirrors the template rows (D72) | S1-AI2 | Registry test: every SPEC §4.1 field present with type and labels |
| S2-AI2 | AI | Prompt v2 and output schema for all fields, conclusions, recommendations | S2-AI1 | Unit tests with recorded responses; opt-in real call on a full fixture |
| S2-AI3 | AI | Guardrails v2, evidence only (D72, D73): quote, numbers, binding, unit conversion, valid options, verbatim text, not assessed, unverifiable → `uncertain` | S2-AI1, S1-AI3 | All guardrail cases in TESTING.md §4 pass |
| S2-AI4 | AI | Evaluation script `scripts/eval`: WER, field precision/recall, unsupported values, rejected counts, latency | S2-AI2, S2-AI3, P07 | Produces a markdown report on the fixture set |
| S2-BE1 | BE | Full report model (`FieldValue`, `ReportState`), rebuild v2 per type (D74, D75), validation warnings (range, FS mismatch, unit, binding, earlier value differs) | S1-BE3, S2-AI1 | Unit tests for SPEC §5.4 and warnings |
| S2-BE2 | BE | Wire prompt v2/guardrails v2 into extraction; session detail returns stored rejections (audio route done in PR #16; no-speech exclusion done in S1) | S2-BE1, S2-AI2, S2-AI3 | API tests: full mock case produces expected state; silent utterance excluded |
| S2-UI1 | UI | Full report form Sections I–VI (read-only clinical fields), status chips, source icons, inline warnings and conflicts | S2-BE2 | Manual with mock full case; Vitest for status rendering |
| S2-UI2 | UI | Rejected-values notice split into "Cần xem" and "Lịch sử" (evidence playback done in PR #16) | S2-BE2, S2-UI1 | Manual: click field → utterance highlighted and plays |
| S2-QA1 | QA | Run 3 full fixtures by live dictation on production | all S2 | Results (fields correct/wrong/missing, rejected values) recorded |

### S3 — Doctor corrections (day 5)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S3-BE1 | BE | `PATCH /report` with `expected_version`: manual edits incl. Section I, conflict resolution; manual protection in merge; rebuild against the latest included results | S2-BE1 | API tests: 409 on stale version; manual kept after extraction; exclude during extraction and reuse the stored result on re-inclusion |
| S3-BE2 | BE | Utterance include/exclude with stored results, ASR retry | S2-BE2 | API tests: exclude only evidence → `unrecorded`; retry after failure |
| S3-UI1 | UI | Editable fields with autosave on blur/Enter (selects immediately), save indicator, 409 handling | S3-BE1 | Vitest for save logic; manual: one save per committed change |
| S3-UI2 | UI | Conflict resolution control; exclude/include and retry buttons; "Báo cáo chưa cập nhật lượt nói mới nhất" banner; extraction failure message with retry | S3-BE1, S3-BE2 | Manual with mock provider forced to fail |
| S3-QA1 | QA | Correction scenarios on production (re-dictate a value, manual fix, exclude utterance) | all S3 | Scenario results recorded |

### S4 — Finalize & DOCX export (day 6)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S4-BE1 | BE | Placeholder template `backend/templates/cardiac_report.docx` derived from the original form (only blanks/boxes replaced); renderer from a report snapshot | S2-BE1 | Golden tests: empty render text equals original form text; filled render matches expected; ☒/☐ correct |
| S4-BE2 | BE | Migration `exports`; `POST /finalize` with all SPEC §6 preconditions; snapshot; S3 upload; `GET /exports/{eid}`; derived session status | S4-BE1, S3-BE1 | API tests for each precondition; snapshot unchanged after later edits |
| S4-UI1 | UI | Finalize dialog (blockers, warnings, blank list + acknowledgement), download, exports menu with "Bản cũ", header status | S4-BE2 | Manual: every blocker visible; Vitest for dialog state |
| S4-QA1 | QA | Finalize a full case on production; open DOCX in Word and compare with the original form | all S4 | Layout identical apart from filled values; result recorded |

### S5 — Session history (day 7)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S5-BE1 | BE | `GET /sessions?q=` with derived status; `DELETE /sessions/{id}` (DB + S3); daily utterance cap | S4-BE2 | API tests: search, delete removes rows and objects, cap rejects before provider call |
| S5-UI1 | UI | History page (table, search, status, open, delete dialog) and navigation | S5-BE1 | Manual; Vitest for list rendering |
| S5-QA1 | QA | Reopen an exported session, edit → "Đã sửa sau khi xuất", finalize again; delete a session | all S5 | Results recorded |

### S6 — Polish & release (day 8)
| ID | Layer | Task | Depends on | Verification |
|---|---|---|---|---|
| S6-UI1 | UI | Polish pass: consistent spacing/typography, loading/empty/error states, keyboard access, 1024–1440 px layouts | S5-UI1 | Manual review checklist in HANDOFF |
| S6-QA1 | QA | Playwright E2E against backend with mock providers: happy path, extraction failure, conflict, finalize blockers | S5 | E2E pass locally |
| S6-AI1 | AI | Full evaluation with real providers on all fixtures; choose default OpenRouter model (D71) | S2-AI4, P07 | Report with raw counts committed to `docs/` (no audio) |
| S6-INFRA1 | INFRA | Production release: README setup, `.env.example`, `backend/AGENTS.md`, `frontend/AGENTS.md`, demo script rehearsal | all | Demo script runs on production URL |

## 4. Stretch (only after S6, D27)
Chunked live transcript preview; continuous VAD; voice correction commands; per-browser session isolation.

## 5. Demo script (synthetic)
New session for a fictional patient → dictate image quality and HR 75 → "LVIDd 48 mi li mét, LVIDs 32, EF 62 phần trăm, FS 33" → "LA 35, Ao 30" → "hở van hai lá nhẹ, không tràn dịch màng ngoài tim" → edit LVIDd to 49 manually, then dictate LVIDd 50 to show the conflict → "kết luận …" → show PASP stays "Chưa ghi nhận" → resolve conflict → "Hoàn tất & tải DOCX", acknowledge blanks, download → edit a value to show "Đã sửa sau khi xuất" → finalize again and show the old export labelled "Bản cũ". Numbers are fictional.
