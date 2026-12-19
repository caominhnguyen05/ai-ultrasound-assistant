# Project context — AI Ultrasound Reporting Assistant

## Problem
A cardiac ultrasound used to be done by three people: a physician interpreting, a technician holding the probe and a typist recording findings. Now one physician scans, interprets and types the report. Patients wait roughly 15 extra minutes while the doctor types (user's estimate; no measured baseline).

## Idea
The physician dictates findings into a microphone while scanning. Speech-to-text produces a transcript; an LLM places what was said into the hospital's report form; the physician checks and edits the report on screen, then confirms and downloads it as DOCX. The goal is to remove typing, not to replace interpretation or diagnosis.

## MVP goal and audience
A deployed, polished demo (frontend on Vercel, backend on Render) for physicians and the project proposer, showing that dictation → report works on synthetic cases and shortens report completion. Built by one developer. See [DECISIONS.md](DECISIONS.md) D01–D07.

## In scope
- One form: Vietnamese cardiac ultrasound reference form ([templates/ultrasound_report_template.docx](templates/ultrasound_report_template.docx)).
- Push-to-talk dictation, cloud ASR (Groq Whisper), cloud LLM extraction (OpenRouter).
- Editable report with evidence per field, finalize confirmation, DOCX export.
- Session history with audio playback.
- Synthetic data only.

## Out of scope
Diagnosis or treatment advice, ultrasound image analysis, device control, hospital system integration, authentication, multi-template support, PDF export, voice correction commands, continuous VAD, model training, clinical validation or certification.

## Success hypothesis (to be measured, not a result)
Illustrative: scan 15 min + typing 15 min → scan 15 min + review 2–3 min. The demo measures report completion time, field accuracy and manual edit rate on synthetic cases ([TESTING.md](TESTING.md)).

## Sources
- Supplied reference form (two pages; terminology is the hospital standard; not an official Vinmec form).
- Groq speech-to-text docs: https://console.groq.com/docs/speech-to-text — request/response only; `whisper-large-v3` and `whisper-large-v3-turbo`; 25 MB upload limit on free tier; minimum billed length 10 s; `prompt` limited to 224 tokens; formats include webm, wav, flac (read 2026-12-18).
- OpenRouter: https://openrouter.ai/docs — verify structured-output support and data-retention routing for the chosen model in the S0 provider spike (S0-INFRA2).
Provider limits and terms change; recheck before relying on them.
