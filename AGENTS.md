# Coding agent instructions

## Project
AI Ultrasound Reporting Assistant MVP: a doctor dictates a cardiac ultrasound exam (push-to-talk), Groq Whisper transcribes it, an LLM via OpenRouter fills the hospital's reference form, the doctor edits, confirms and downloads a DOCX ("Hoàn tất & tải DOCX"). Stack: Next.js + TypeScript (`frontend/`), FastAPI + PostgreSQL (`backend/`), AWS S3 for audio; frontend on Vercel, backend as a Docker container on Render, database on Neon. Synthetic data only. Solo developer.

## Read first
Always read `HANDOFF.md` (current state), `docs/TASKS.md` (task status) and `docs/SAFETY.md` (non-negotiable rules). Then, as relevant:
- `docs/SPEC.md` — MVP specification: flows, screens, requirements, report model, extraction rules (implement from this)
- `docs/ARCHITECTURE.md` — repo layout, data model, API, AI components, deployment, configuration
- `docs/IMPLEMENTATION_PLAN.md` — slices, tasks, dependencies, acceptance checks
- `docs/DECISIONS.md` — decision register (single source of truth)
- `docs/GLOSSARY.md` — field keys, Vietnamese labels, units, spoken forms
- `docs/TESTING.md` — test layers, required cases, evaluation metrics, commands
- `docs/PROJECT_CONTEXT.md` — problem, goal, scope, sources
- `backend/AGENTS.md`, `frontend/AGENTS.md` — area-specific commands and conventions (when working there)

`docs/templates/ultrasound_report_template.docx` is the supplied reference form (hospital-standard terminology, not an official Vinmec form). Never modify it; derive copies instead.

## Working agreement
- Decision status: CONFIRMED = decided by user; ASSUMED = default the user may change; PENDING = needs a decision; DEFERRED = after MVP. Never promote a status without explicit user approval.
- Before implementing, produce a repository-aware plan, list assumptions and open decisions, and get approval. Do not overwrite existing files or change architecture without approval.
- Implement small vertical slices; run tests per task; report commands, actual outcomes, failures and remaining work. Update `HANDOFF.md`, `docs/TASKS.md`, and `docs/DECISIONS.md` for new or changed decisions. Never claim tests passed unless run.
- Keep ASR and LLM providers behind interfaces with mock implementations; default tests run offline with mocks. Fixed deterministic pipeline; no agent frameworks, RAG, multi-agent or training.
- Record only what the doctor says: preserve evidence; never invent findings, numbers, diagnoses or recommendations; unknown is not normal. Nothing is exported without the doctor's explicit finalize confirmation; no signatures. Fail closed on stale version, report not reflecting all included utterances, unresolved conflicts, session mismatch, invalid schema or provider error; guardrail-rejected values are dropped and shown, never applied.
- Synthetic data only. Never commit secrets, real patient audio, transcripts or reports. Environment variables only; `.env.example` holds names, never values. Logs contain no transcript text, field values or patient fields.
- No real hospital integration or transfer of real patient data.
- Clear naming, typed interfaces, validation, tests, reproducible README. Minimal dependencies; ask before adding a significant one.

## Completion report
List implemented tasks, files changed, test results (commands and actual output summary), unresolved risks, decisions made and next tasks. User-facing UI in Vietnamese; code and docs in English.
