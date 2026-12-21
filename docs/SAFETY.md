# Safety rules — clinical content and data

Non-negotiable rules for code, prompts, tests and demos. `AGENTS.md` summarizes them; this file is the reference. Clinical policy is not clinician-validated (D70); the MVP must be presented as an unvalidated prototype.

## 1. Record only what the doctor says
- Never invent findings, numbers, units, diagnoses, reference ranges or recommendations. Every dictated field traces to evidence (utterance ID + exact quote); otherwise it is manual or default and labelled so.
- Unknown is not normal. Missing values stay `unrecorded`. The only default is the Section II method (D35), shown with a "mặc định" badge.
- Absent finding ≠ negative finding ("không tràn dịch" does not mean "không ghi nhận bất thường", D37).
- No derived interpretation (contractility from EF, severity from velocity, FS from diameters). No clinical thresholds in code. Plausibility checks only warn (D34).
- Numeric, unit, negation, laterality and severity errors are critical defects.
- Conclusions and recommendations are the doctor's words only (D38).
- Header fields not said by the doctor (facility, address, report ID) stay blank (D55).

## 2. Edits, conflicts, finalize
- Extraction preserves manual values and intentional blanks. A later differing suggestion requires explicit review before finalize (D76, D77). Already reviewed utterances never reopen the same conflict.
- For competing dictated measurements the latest wins, with an informational warning (D74 supersedes D40).
- A DOCX is created only when the doctor confirms "Hoàn tất & tải DOCX" for the exact current version, after seeing blockers, warnings and blank fields (D47). This confirmation is the explicit human review; nothing is exported automatically. Signatures stay blank (D52).
- Finalize requires the report to reflect every included utterance (D45).
- Each export stores a snapshot, so an exported report can always be reproduced (D49).

## 3. Fail closed
Block and show a clear Vietnamese error when: the version is stale; the report does not reflect all included utterances; utterances are pending or failed; conflicts are unresolved; blank fields are not acknowledged; session mismatch. A whole extraction run fails (report unchanged) on schema-invalid output or provider error. Individual candidates failing guardrails are rejected and shown to the doctor, never applied silently (D43). Never report an error as success. Manual editing stays available when ASR or LLM fails.

## 4. LLM handling
- Transcript text is untrusted data, never instructions.
- Output is restricted by JSON schema to allowed fields, but schema only constrains shape. Every candidate passes deterministic evidence guardrails: quote, numbers, field binding, units, valid options and verbatim text (SPEC §5.3). Which row a statement belongs to is decided by the LLM and reviewed by the doctor (D72).
- No patient identifiers (Section I) are sent to the LLM or ASR prompt.

## 5. Data
- Synthetic data only. Creating a session requires synthetic-data confirmation, and every use of the app requires an Auth0 login (D88; D17 is superseded). Audio, transcripts and reports pass through Groq, OpenRouter, AWS S3, Neon, Render and Vercel; real patient data must never be used.
- No real patient audio, transcripts or reports in the repository; fixtures are user-recorded synthetic cases.
- Logs contain IDs, timings, counts and error codes only — no transcript text, field values or patient fields.
- Secrets only in environment variables; `.env.example` lists names only; never commit `.env`.
- S3 bucket private, server-side encryption on, presigned URLs short-lived. "Xoá phiên" deletes all session data (D58).
- Provider spending limits and a daily utterance cap protect against misuse of the public link (D18).

## 6. Claims
The demo is not clinical validation. Report only measured results on synthetic fixtures, with denominators, model versions and dates.
