# Agent handoff

## Current state (2026-12-18)
Planning complete; **no code yet**. Docs rewritten after the requirements review. SPEC, ARCHITECTURE and IMPLEMENTATION_PLAN are **drafts awaiting user approval** (task P05). Planning docs, README and .gitignore are in the initial git commit.

## Latest update — 2026-12-18
- Tasks: P01–P04 DONE; P05 (approval), P06 (accounts/keys), P07 (synthetic fixtures) NOT STARTED; all S0–S6 tasks NOT STARTED. See `docs/TASKS.md`.
- Changes:
  - Rewrote `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TASKS.md`, `docs/DECISIONS.md` (renumbered), `docs/GLOSSARY.md`, `docs/SAFETY.md`, `docs/TESTING.md`.
  - Deleted `docs/REQUIREMENTS.md` (content merged into `docs/SPEC.md`).
  - Reference form now at `docs/templates/ultrasound_report_template.docx` (moved by user).
  - Previous drafts backed up outside the repo (assistant scratchpad, temporary).
- Key decisions: Next.js on Vercel; FastAPI; PostgreSQL; S3 audio; Groq `whisper-large-v3`; OpenRouter LLM; push-to-talk, transcript first then LLM; transcript not editable; DOCX only; no auth on demo link; record only what the doctor says. Full list in `docs/DECISIONS.md`.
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
2. Start S0 (S0-BE1, S0-BE2, S0-UI1, then S0-INFRA1/2). S0-INFRA1 gate decides whether FastAPI stays on Vercel (D13).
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
