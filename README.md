# AI Ultrasound Reporting Assistant

A doctor dictates the findings of a cardiac ultrasound exam. Speech-to-text turns the audio into a transcript, an LLM places what was said into the hospital's report form, and the doctor checks, edits and downloads the finished report as a Word (DOCX) file.

The goal is to remove the typing a doctor does after each scan. The tool does not interpret images, make diagnoses or add anything the doctor did not say.

> **Status: planning.** The specification and implementation plan are drafts awaiting approval. No application code exists yet. Setup instructions will be added when the first slice (S0) is built.

> **Synthetic data only.** This is a demo prototype. It is not clinically validated and must not be used with real patient data. Audio and text are processed by third-party cloud services.

## How it works

1. Create a session and enter synthetic patient details.
2. Press **Space** (or the record button) to start and stop dictating. Each press records one utterance.
3. The transcript of each utterance appears first. The report form then updates with the extracted values, each linked to the words that support it.
4. Correct anything by hand. Values the system could not verify are flagged or listed for review, never filled in silently.
5. Click **"Hoàn tất & tải DOCX"**. A dialog shows conflicts, warnings and blank fields; after you confirm, the filled-in report form downloads.

The user interface is in Vietnamese. The report follows a supplied reference form for Vietnamese cardiac ultrasound ([docs/templates/ultrasound_report_template.docx](docs/templates/ultrasound_report_template.docx)); it is not an official Vinmec form.

## Planned stack

| Part | Technology |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Python, FastAPI, SQLAlchemy, Alembic |
| Database | PostgreSQL (Neon in deployment) |
| Speech-to-text | Groq Whisper `whisper-large-v3` |
| Report extraction | LLM via OpenRouter, with deterministic checks on every extracted value |
| Audio and exports | AWS S3 |
| Hosting | Vercel |

Speech-to-text and LLM providers sit behind interfaces with mock implementations, so tests run offline.

## Repository layout

```
AGENTS.md        Instructions for coding agents (Codex, Claude Code, Copilot, ...)
CLAUDE.md        Imports AGENTS.md for Claude Code
HANDOFF.md       Current state and next steps
docs/            Specification, architecture, plan, decisions, safety rules
frontend/        Next.js app (not created yet)
backend/         FastAPI app (not created yet)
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

## Getting started

Not available yet. After slice S0, this section will cover prerequisites, environment variables (`.env.example`), local database setup, and the commands to run and test the frontend and backend.

## Disclaimer

This software is a prototype for demonstration. It does not provide medical advice, diagnosis or treatment, and its output must be reviewed by a qualified clinician.
