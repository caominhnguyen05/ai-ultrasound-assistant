# Task tracker

Status: `NOT STARTED` | `IN PROGRESS` | `BLOCKED` | `DONE`. Mark `DONE` only after the task's verification in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) §3 passes; record the result in `HANDOFF.md`. Layers: INFRA · AI · BE · UI · QA.

## Planning and user tasks
| ID | Task | Status | Notes |
|---|---|---|---|
| P01 | Project git repository | DONE | 2026-12-18; private GitHub repo, default branch `main` |
| P02 | Agent instruction/docs layout | DONE | 2026-12-18 (D61) |
| P03 | Requirements review and decisions | DONE | 2026-12-18, see DECISIONS.md |
| P04 | SPEC, ARCHITECTURE, IMPLEMENTATION_PLAN | DONE | Revised after external review (D43–D49, D59); plan restructured into vertical slices |
| P05 | User approval of SPEC/ARCHITECTURE/plan | DONE (user approved in chat 2026-12-19) | Blocks all S0+ tasks |
| P06 | Accounts and keys (Groq, OpenRouter with spending limit, AWS S3 bucket + IAM user, Vercel, Render, Neon) | DONE (2026-12-19; all accounts and keys set up) | User |
| P07 | Synthetic fixtures recorded | DONE | User; full-01 and full-02 recorded 2026-12-21 (.m4a), full-03 recorded 2026-12-22 (.mp3) |

## S0 — Foundation
| ID | Layer | Task | Status |
|---|---|---|---|
| S0-BE1 | BE | FastAPI scaffold + health | DONE (2026-12-19; 14 pytest passed, ruff clean, manual /api/health 200) |
| S0-BE2 | BE | SQLAlchemy/Alembic + DB health | DONE (2026-12-19; 15 pytest passed, 0 skipped; alembic at 0001_baseline) |
| S0-UI1 | UI | Next.js scaffold + layout shell | DONE (2026-12-19; 13 vitest passed, lint clean, build OK, manual Chrome check ok). The persistent synthetic-data banner was removed after S1 per D17. |
| S0-INFRA1 | INFRA | Docker + Render backend, Neon, Vercel frontend | DONE (2026-12-19; deployed, verified in Chrome on production and preview; outstanding: idle wake-up timing, Edge check) |
| S0-INFRA2 | INFRA | Provider spike (S3, Groq, OpenRouter) | DONE (2026-12-19; spike exit 0, all three checks pass; report in HANDOFF) |

## S1 — Thin end-to-end thread
| ID | Layer | Task | Status |
|---|---|---|---|
| S1-AI1 | AI | ASR interface + Mock + Groq | DONE (2026-12-19) — see HANDOFF; whisper prompt finding |
| S1-AI2 | AI | Registry (3 fields) + Extractor + prompt v1 | DONE (2026-12-19) |
| S1-AI3 | AI | Guardrails v1 | DONE (2026-12-19) |
| S1-BE1 | BE | Core tables + session endpoints | DONE (2026-12-19) |
| S1-BE2 | BE | Audio store + utterance upload/ASR | DONE (2026-12-19) |
| S1-BE3 | BE | Extraction service v1 + `/extract` | DONE (2026-12-19) |
| S1-UI1 | UI | API client + new session + workspace skeleton | DONE (2026-12-19) |
| S1-UI2 | UI | Recorder + upload queue | DONE (2026-12-19; user confirmed the real-microphone check in Chrome and Edge) |
| S1-UI3 | UI | Utterance list + minimal report panel | DONE (2026-12-19) |
| S1-UI4 | UI | Recorder with ElevenLabs UI LiveWaveform, scrolling ruler and collapsible transcripts (D65–D67) | DONE (2026-12-19, synthetic browser check and 77 frontend tests) |
| S1-QA1 | QA | Thin thread on production (gate) | DONE (2026-12-19; production API runs with the five clips passed after D62; user reports the manual browser checks complete: real microphone in Chrome and Edge, cold start; user-reported, figures not recorded; known gaps carried to S2, see HANDOFF) |

## S2a — Per-utterance extraction (plan: docs/plans/S2a-per-utterance-extraction.md)
| ID | Layer | Task | Status |
|---|---|---|---|
| S2a-BE1 | BE | Migration 0003: `extract_status`, `extract_result` on utterances | DONE (2026-12-20) |
| S2a-BE2 | BE | Report rebuild from per-utterance results + per-utterance extraction service (D69) | DONE (2026-12-20) |
| S2a-UI1 | UI | Keep partial report progress on failure outcomes | DONE (2026-12-20) |
| S2a-QA1 | QA | Neon migration, deploy, five clips through the production API, user browser check | DONE (2026-12-20: migration, deploy and production API run done by me; Chrome check with repeated EF values done by the user, user-reported) |

## S2b — Full report form (plan: docs/plans/S2b-full-form.md, approved 2026-12-20; decisions D72–D75)
| ID | Layer | Task | Status |
|---|---|---|---|
| S2b-1 | Docs | Record D72–D75; align SPEC, GLOSSARY, TESTING, ARCHITECTURE, SAFETY | DONE (2026-12-20) |
| S2-AI1 | AI | Field registry mirroring the template rows + `fields.json` export (S2b-2) | DONE (2026-12-20, branch s2b-full-form) |
| S2-BE1a | BE | Report model v2: typed values, detail, method default (S2b-3) | DONE (2026-12-20, branch s2b-full-form) |
| S2-AI2 | AI | Extraction contract v2: candidate, output schema, prompt `extract_v2` (S2b-4) | DONE (2026-12-20, branch s2b-full-form) |
| S2-AI3 | AI | Guardrails v2, evidence only (S2b-5) | DONE (2026-12-20, branch s2b-full-form) |
| S2-BE1 | BE | Rebuild v2 per type + warnings (S2b-6) | DONE (2026-12-20, branch s2b-full-form) |
| S2-BE2 | BE | Wire v2 extraction; session detail returns stored rejections (S2b-7; audio route done in PR #16, no-speech exclusion done in S1) | DONE (2026-12-20, branch s2b-full-form) |
| S2-UI1 | UI | Report form renders every field type from the registry (S2b-8; Sections I–VI layout done in PR #16) | DONE (2026-12-20, branch s2b-full-form) |
| S2-UI2 | UI | Rejected values "Cần xem / Lịch sử" (S2b-9; evidence playback done in PR #16) | DONE (2026-12-20, branch s2b-full-form) |
| S2b-10 | AI | Real-provider check on FULL-01..03 | DONE (2026-12-20; re-run 2026-12-21 with gpt-5.4-mini: 19 real tests passed, conclusions complete) |
| S2-AI4 | AI | Evaluation script (S2b-11; report needs P07 audio) | DONE for S2 (2026-12-21): script, `--pause` pacing (Groq 10 requests/min) and first report `docs/eval/2026-12-21-s2.md` for full-01/02. Rerun with full-03 once recorded (P07) |
| S2-QA1 | QA | FULL-01..03 dictated live on production (user) | DONE (2026-12-21, reported by the user) |

## S3 — Doctor corrections

[S3 plan](plans/S3-doctor-corrections.md) · MVP behavior confirmed in D24 and D76–D78. Integrated S2b through `2a15e0d`. See [offline results](TESTING.md).

| ID | Layer | Task | Status |
|---|---|---|---|
| S3-BE1 | BE | Report PATCH + manual protection + concurrency | DONE (2026-12-20, local S3 branch) |
| S3-BE2 | BE | Include/exclude + ASR retry | DONE (2026-12-20, local S3 branch) |
| S3-UI1 | UI | Editable fields + autosave | DONE (2026-12-20, local S3 branch) |
| S3-UI2 | UI | Conflicts, exclude/retry, failure banners | DONE (2026-12-20, local S3 branch) |
| S3-QA1 | QA | Correction scenarios on production | DONE 2026-12-21 — production scenarios A-E passed (see HANDOFF). |

## S4 — Finalize & DOCX export
| ID | Layer | Task | Status |
|---|---|---|---|
| S4-BE1 | BE | Placeholder template + renderer | DONE on `s4-docx-template-renderer`. All 272 backend tests passed with disposable PostgreSQL, including 36 DOCX golden tests. |
| S4-BE2 | BE | Finalize endpoint + exports | DONE on `s4-finalize-exports`. 303 backend tests passed with local PostgreSQL (18 finalize/export API tests); frontend tsc, eslint and 111 vitest tests passed. |
| S4-UI1 | UI | Finalize dialog + exports menu | DONE on `s4-finalize-ui`. Frontend vitest 144 passed (22 files); lint, tsc and build clean. Manual Chrome check against a local backend: blanks listed, finalize downloads the DOCX, edit shows "Đã sửa sau khi xuất", second finalize lists two exports with "Bản cũ". |
| S4-QA1 | QA | DOCX layout check in Word | DONE 2026-12-21 — production session QA-S4-001 finalized; DOCX layout matches the original form apart from filled values (see HANDOFF). One finding: pericardium detail prints after an unticked "Có:". |

## S5 — Session history
| ID | Layer | Task | Status |
|---|---|---|---|
| S5-BE1 | BE | List/search, delete, daily cap | DONE on `s5-be1-history-api`. 331 backend tests passed with local PostgreSQL (24 real-provider tests deselected), ruff clean; migration `0005_history` round-trips; frontend vitest 149, tsc, eslint and build clean. |
| S5-UI1 | UI | Paged history and delete dialog | DONE on `s5-ui1-history-page`. Backend 333, frontend 168, and local Chrome smoke passed. |
| S5-QA1 | QA | Reopen/re-export/delete scenarios (plan `docs/plans/S5-QA1-reopen-reexport-delete.md`) | DONE 2026-12-22, PASS. Create, extract, finalize (v2), reopen from history, edit ("Đã sửa sau khi xuất"), finalize again (v3), v2 and v3 downloads with the right content, and delete all behaved as specified on production; after the delete the session's folder was gone from the S3 bucket (checked by the owner in the S3 console). |
| AUTH0-BE | BE | Auth0 token verification on every API route (plan `docs/plans/AUTH0-login.md` tasks 1–3, branch `auth0`) | DONE on `auth0`: 373 backend tests passed (24 real-provider deselected), ruff clean. Not deployable alone: merge with the frontend tasks 4–8 (the API refuses tokenless requests). |
| AUTH0-FE | UI | Proxy, login page, route protection, header sign-in/out (plan tasks 4–8) | DONE on `auth0` (rebased on main after PR #41): backend 375 passed, frontend vitest 234 passed (30 files), eslint, tsc and `next build` clean. Manual checks (plan task 8): see HANDOFF. |
| AUTH0-QA | QA | Production sign-in, full session, sign-out | DONE 2026-12-21, PASS. Sign-in, create, upload through the proxy, extraction, audio playback, finalize, DOCX download, delete and sign-out all worked on production; logged-out requests get 401 or the login page. Microphone recording was not exercised (see HANDOFF). |
| D90-BE | BE | Per-doctor session history: owner column, owner check on every session route, assign command (plan `docs/plans/D90-per-doctor-history.md`, branch `d90-per-doctor-history`) | DONE on `d90-per-doctor-history`: 395 backend tests passed (24 real-provider deselected, local PostgreSQL), ruff clean, `openapi.json` unchanged, migration `0006_session_owner` round-trips. No frontend change. |
| D90-QA | QA | Two doctors locally with real Auth0; production migration, assign command and check | DONE 2026-12-22, PASS. Local (2026-12-21) and production: migration 0006 applied to Neon before merging PR #44, assign command gave 13 existing sessions to the owner's account; the owner sees all 13 and opens them, `doctor-test-1` sees an empty history, finds nothing for "QA-S4", and gets 404 "Không tìm thấy phiên." for the owner's session (API and page). See HANDOFF. |

## S6 — Polish & release
| ID | Layer | Task | Status |
|---|---|---|---|
| S6-UI1 | UI | UI polish pass (visual refresh plan `docs/plans/S6-UI1-visual-refresh.md`, D91) | DONE 2026-12-22: visual refresh (#47), loading skeletons (#49), error pages, Space shortcut and account menu (#50, #51, D101); no paper form (D100). Review checklist and live checks in HANDOFF |
| S6-UI2 | UI | Public landing page (plan `docs/plans/S6-UI2-landing-page.md`, D103, D104) | DONE: built and checked locally 2026-12-22, merged in PR #58; admin and doctor views later checked on production (D113, PR #67). Signed-out page and logout on production not recorded |
| S6-UI3 | UI | Landing page motion (D111) | DONE 2026-12-23: tests, lint and build passed, measured on a local production build, merged in PR #65. Not recorded: check on production, a real phone, Safari, Firefox |
| S6-QA1 | QA | Playwright E2E (plan `docs/plans/S6-QA1-e2e.md`) | DONE 2026-12-22: 4 scenarios pass locally (happy path, extraction failure, conflict, stale version; blockers asserted in the last three). Not in CI |
| S6-AI1 | AI | Full evaluation + model choice (D71) | DONE (2026-12-22): report `docs/eval/2026-12-22-s6.md` (precision 53/55, recall 53/56, `lvef` wrong on full-02 from a transcription error). D71 keeps `openai/gpt-5.4-mini`; the `lvef` error is an accepted limitation (D102) |
| S6-INFRA1 | INFRA | Production release + docs + demo | IN PROGRESS: README, `.env.example` and agent notes updated (`s6-infra1-docs`). Demo rehearsed on production with recorded audio (2026-12-22, HANDOFF). Remaining: a check with a real microphone |

## Admin dashboard (D108)
| ID | Layer | Task | Status |
|---|---|---|---|
| ADMIN-BE | BE | Accounts table, account check on every request, Auth0 directory, admin API, import command (plan `docs/plans/ADMIN-dashboard.md` tasks 1–5) | DONE on `admin-dashboard` 2026-12-23: 489 backend tests passed after the fixes from an independent review, ruff clean, migration `0007_accounts` round-trips. Merged in PR #60 |
| ADMIN-FE | UI | Accounts, overview and log pages in a sidebar, blocked page, admin entry in the account menu (tasks 6–8) | DONE on `admin-dashboard` 2026-12-23: 343 frontend tests passed, eslint, tsc and `next build` clean, 4 E2E scenarios passed, screens checked at 390, 1024 and 1440 px. Merged in PR #60 |
| ADMIN-QA | QA | Auth0 and Render settings, import, production check (task 10) | DONE 2026-12-23: account list, search, overview and log checked on production after PR #66; the user reports the remaining check done, with the password email received |
| ADMIN-ROLE | BE+UI | Admin and doctor are separate roles (D109) | DONE on `admin-no-sessions` 2026-12-23: 492 backend and 349 frontend tests passed, ruff, eslint, tsc and `next build` clean, 4 E2E scenarios passed. Merged in PR #61; admin landing view checked on production (PR #67). Not recorded: the session block with a real login |
| ADMIN-NAV | UI+BE | Toggle and brand inside the admin sidebar, accounts listed by latest sign-in (D110) | DONE on `admin-sidebar-brand` 2026-12-23: backend and frontend tests (one timeout passed on rerun), lint, build and 4 E2E scenarios passed. Merged in PR #63 |
