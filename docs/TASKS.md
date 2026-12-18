# Task tracker

Status: `NOT STARTED` | `IN PROGRESS` | `BLOCKED` | `DONE`. Mark `DONE` only after the acceptance check in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) is verified; record verification in `HANDOFF.md`.

## Planning
| ID | Task | Status | Notes |
|---|---|---|---|
| P01 | Project git repository | DONE | 2026-12-18; no commits yet |
| P02 | Agent instruction/docs layout | DONE | 2026-12-18 (D61) |
| P03 | Requirements review and decisions | DONE | 2026-12-18, see DECISIONS.md |
| P04 | SPEC, ARCHITECTURE, IMPLEMENTATION_PLAN rewritten | DONE | 2026-12-18; revised same day after external review (D43–D49, D59); awaiting user approval |
| P05 | User approval of SPEC/plan | NOT STARTED | Blocks T01+ |
| P06 | Accounts and keys ready (Groq, OpenRouter with spending limit, AWS S3 bucket + IAM user, Vercel, Neon) | NOT STARTED | User |
| P07 | Synthetic fixtures recorded | NOT STARTED | User; see TESTING.md §3 |

## Implementation
| ID | Slice | Task | Status |
|---|---|---|---|
| T01 | S0 | Backend scaffold | NOT STARTED |
| T02 | S0 | Frontend scaffold | NOT STARTED |
| T03 | S0 | Database + migrations | NOT STARTED |
| T04 | S0 | Deploy spike | NOT STARTED |
| T05 | S1 | Field registry | NOT STARTED |
| T06 | S1 | Report model | NOT STARTED |
| T07 | S1 | Merge engine | NOT STARTED |
| T08 | S1 | Validation + finalize preconditions | NOT STARTED |
| T09 | S2 | ASR adapters | NOT STARTED |
| T10 | S2 | Extractor adapters + prompt | NOT STARTED |
| T11 | S2 | Guardrails | NOT STARTED |
| T12 | S2 | Eval script | NOT STARTED |
| T13 | S3 | Session endpoints + cap | NOT STARTED |
| T14 | S3 | Utterance endpoints + S3 | NOT STARTED |
| T15 | S3 | Extraction service + report PATCH | NOT STARTED |
| T16 | S5 | Finalize + export download | NOT STARTED |
| T17 | S4 | API client, history, new session | NOT STARTED |
| T18 | S4 | Recorder + upload queue | NOT STARTED |
| T19 | S4 | Workspace | NOT STARTED |
| T20 | S5 | Finalize dialog + exports menu | NOT STARTED |
| T21 | S5 | Placeholder template | NOT STARTED |
| T22 | S5 | DOCX renderer | NOT STARTED |
| T23 | S6 | Playwright E2E | NOT STARTED |
| T24 | S6 | Full evaluation | NOT STARTED |
| T25 | S6 | Production deploy + docs + demo | NOT STARTED |
