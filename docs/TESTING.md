# Testing and evaluation

## 1. Commands
All default test commands run offline with `ASR_PROVIDER=mock`, `LLM_PROVIDER=mock`, `AUDIO_STORE=local`, and a local PostgreSQL test database (`TEST_DATABASE_URL` in `backend/.env`; DB tests are skipped when it is unset). Real provider calls run only in the evaluation script, opt-in.

Backend (in `backend/`):
- Tests: `.venv/Scripts/python -m pytest -v`
- Lint: `.venv/Scripts/python -m ruff check .`
- Format check: `.venv/Scripts/python -m ruff format --check .`

Frontend (in `frontend/`):
- Tests: `npm test`
- Lint: `npm run lint`
- Build and type-check: `npm run build`

Status after S2a (2026-12-20): backend 115 passed, 9 deselected (real-provider tests, run with `RUN_REAL=1 pytest -m real -s`); frontend 77 passed (one pre-existing flaky test, `use-recorder.test.tsx` "shares one microphone stream…", fails in about 1 of 3 full runs; passes alone). If every Vitest file fails with "failed to find the current suite" after a Next build/dev run, delete `frontend/.next` and `frontend/node_modules/.vite` and rerun.

## 2. Test layers
| Layer | Tool | Scope |
|---|---|---|
| Domain unit | pytest | Field registry, report model, merge, validation, finalize preconditions |
| Guardrails unit | pytest | Schema, quote, field binding, unit, negation, verbatim and not-assessed checks on hand-written LLM outputs |
| API | pytest + httpx | Endpoints with mock providers and local audio store |
| Export golden | pytest | Empty render equals original form text; filled render matches expected text; checkbox rendering |
| Frontend unit | Vitest | Recorder state machine, upload queue, form status rendering |
| E2E | Playwright | Full flow in Chrome against backend with mock providers |
| Evaluation | `scripts/eval` | Real Groq + OpenRouter on synthetic fixtures |

## 3. Synthetic fixtures (recorded by the user, D25)
Layout: `fixtures/synthetic/<case_id>/` with `utterances/NN.webm`, `transcript.txt` (reference text per utterance), `expected.json` (expected report fields). Synthetic only; no real patients.

Target set:
- 10 complete cases covering every field at least once across the set.
- 10 hard cases: cm vs mm; missing unit; LVIDd vs LVIDs; 48 vs 84; negation ("không tràn dịch", "không hở"); valve with both regurgitation and stenosis; "các van bình thường"; "không đánh giá được van ĐMP"; same field dictated twice with different values; more than three conclusions; silence-only utterance; background noise.

## 4. Required automated cases
- Value only from evidence: hand-crafted LLM output with an invented value, a quote not in the transcript, or a wrong utterance id → rejected and listed.
- Wrong field binding: "LVIDd 48 mm, LVIDs 32 mm" with candidate `lvids = 48` → rejected; `lvids = 32` → pass.
- Negation inversion: "không hở van hai lá" with candidate mitral `regurgitation` → rejected; "van hai lá bình thường" with `regurgitation` → rejected.
- Severity not verbatim: "hở van hai lá nhẹ" with severity "vừa" → rejected.
- Unverifiable binding: "LVIDd và LVIDs lần lượt 48 và 32" → applied as `uncertain` with `binding_unverified`.
- Value retention: re-run where the LLM omits a previously recorded field whose evidence utterance is still included → value kept with `not_reconfirmed`.
- Unit: "4,8 cm" → 48 mm with original kept; "LVIDd 48" without unit → `uncertain`.
- Manual edit then new dictation with a different value → manual kept, conflict set.
- Two dictated values → latest shown, conflict, finalize blocked until resolved.
- Excluding the only evidence utterance → field back to `unrecorded`.
- Silent utterance (high no-speech) → excluded, report unchanged.
- Invalid LLM output / provider error → report unchanged, run recorded as failed.
- Finalize with stale version → 409; with conflicts, pending/failed utterances, or without blank acknowledgement → rejected with a specific code.
- Utterance basis: new transcript saved but extraction failed → finalize rejected; excluding that utterance → finalize allowed without a new extraction.
- Extraction concurrency: utterance set changes during the LLM call → run discarded (`discarded_stale`); manual edit during the call → kept and merged.
- Edit after finalize → status "Đã sửa sau khi xuất"; finalize again creates a second export; the first export still downloads unchanged.
- Export snapshot: editing Section I after export does not change the stored snapshot or file.
- Upload retry with the same seq → one utterance.
- Daily cap reached → rejected before any provider call.
- Delete session → DB rows and stored audio/exports removed.
- Two sessions in parallel → no cross-session data.

## 5. Evaluation metrics (scripts/eval)
- ASR: WER per utterance and overall (document Vietnamese normalization: lowercase, punctuation removed, numbers normalized); abbreviation recognition rate.
- Extraction: field precision/recall vs `expected.json`; numeric+unit accuracy; negation/severity accuracy; unsupported-value count (target 0); candidates dropped by guardrails.
- Latency: p50/p95 for ASR and extraction; utterance duration.
- Workflow (manual demo runs): time from last utterance to finalize; number of manual edits (from `extraction_runs` vs exported snapshot).
- Always report raw counts, denominators, model ids, prompt version and date.

## 6. Release gate for the demo
All automated tests pass; zero unsupported values on the fixture set; all finalize/session tests pass; known limitations listed in HANDOFF.md. Not proof of clinical safety.
