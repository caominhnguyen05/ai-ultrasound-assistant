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

Status after S2b (2026-12-20, branch `s2b-full-form`): backend 174 passed, 12 deselected (real-provider tests, run with `RUN_REAL=1 PYTHONUTF8=1 pytest -m real -s`); frontend 97 passed (the pre-existing flaky `use-recorder.test.tsx` "shares one microphone stream…" test may still fail about 1 in 3 full runs; passes alone). On Windows run Vitest from a `C:\` (uppercase drive) working directory, e.g. PowerShell `Set-Location C:\...\frontend; npx vitest run`: from Git Bash's `c:/` path every file fails with "failed to find the current suite" (Vitest loaded twice by drive-letter case). Otherwise delete `frontend/.next` and `frontend/node_modules/.vite` and rerun. Evaluation script: `python -m scripts.eval ../fixtures/synthetic --out ../docs/eval/<date>-s2.md` (needs the P07 audio fixtures).

### CI (GitHub Actions)
`.github/workflows/backend.yml` (ruff check and format, `pytest -q` against a throw-away Postgres 16 service, `fields.json` and `openapi.json` must match the code, backend image builds) and `.github/workflows/frontend.yml` (`npm ci`, lint, `tsc --noEmit`, vitest, `next build`, `schema.d.ts` must match `openapi.json`). Both run on every pull request and on every push to `main` (no path filter, so a required check never stays pending). CI holds no secrets: real-provider tests (`-m real`) and `scripts.eval` stay manual. To make a failing check block merging, require the checks `backend-check`, `backend-docker` and `frontend-check` in the GitHub ruleset for `main`.

### S3 offline verification (2026-12-20)

- Backend on a separate disposable PostgreSQL 17 cluster, `python -m pytest -q --tb=short --basetemp=.pytest_cache/s3tests` with `TEST_DATABASE_URL` pointing only to that cluster. **199 passed, 12 real-provider tests deselected**. The fixture truncates its database. Ruff check and format check passed.
- Frontend `npm.cmd test -- --configLoader runner` reported **109 passed across 17 files**. The recorder test now waits for the waveform effect to attach to the stream. Lint and the production build passed. Generated OpenAPI and TypeScript types were refreshed.
- Local production build, FastAPI, synthetic clips and mock providers. Headless Chrome and Edge at 1024 and 1280 px each passed the following scenario. Edit the patient name and sex, inspect the highlighted EF quote, reject invalid numeric input, force a 409 and retry, edit 62% to 60%, add a note and reload. Dictate 55%, retain 60%, clear it, add an unrelated utterance and reload. Check the blank persists. Exclude and restore a recording. Edit a valve option and a conclusion, then reopen.
- Separate Chrome run with simulated API failures verified retry for ASR and extraction and the missing-unit prompt. These checks cover UI behavior. They do not measure provider accuracy or real S3 access.
- S3-QA1 remains open. After S2-QA1 and a compatible deployment, repeat the correction and exclusion scenarios with synthetic data on production, including browser audio playback, and record actual results.

## 2. Test layers
| Layer | Tool | Scope |
|---|---|---|
| Domain unit | pytest | Field registry, report model, merge, validation, finalize preconditions |
| Guardrails unit | pytest | Schema, quote, field binding, unit, option, verbatim and not-assessed checks on hand-written LLM outputs (D72, D73) |
| API | pytest + httpx | Endpoints with mock providers and local audio store |
| Export golden | pytest | Empty render equals original form text; filled render matches expected text; checkbox rendering |
| Frontend unit | Vitest | Recorder state machine, upload queue, form status rendering |
| E2E | Playwright | Full flow in Chrome against backend with mock providers |
| Evaluation | `scripts/eval` | Real Groq + OpenRouter on synthetic fixtures |

## 3. Synthetic fixtures (recorded by the user, D25)
Layout: `fixtures/synthetic/<case_id>/` with `utterances/NN.webm`, `transcript.txt` (reference text per utterance), `expected.json` (expected report fields). Synthetic only; no real patients.

Target set:
- 10 complete cases covering every field at least once across the set.
- 10 hard cases: cm vs mm; missing unit; LVIDd vs LVIDs; 48 vs 84; negated findings ("không tràn dịch", "không hở"); valve with both regurgitation and stenosis; "các van bình thường"; "không đánh giá được van ĐMP"; same field dictated twice with different values; more than three conclusions; silence-only utterance; background noise.

## 4. Required automated cases
- Authentication (D88, offline; JWTs signed by a key generated inside the test): every `/api` operation except health returns 401 `unauthenticated` without a token (the list comes from the OpenAPI document, so a new route cannot be forgotten); an expired token, a wrong audience, a wrong issuer, another key, `alg: none`, an HS256 token signed with the public key and a malformed token are refused; a refused token appears in no response body or log line; `AUTH_PROVIDER` unset defaults to `auth0`, and `auth0` without domain or audience stops startup. The test suite sets `AUTH_PROVIDER=disabled` in `tests/conftest.py`.
- Per-doctor separation (D90, `tests/api/test_session_owner.py`, two signed tokens with different `sub`): a new session belongs to its creator; the history, search and page counts show only the caller's sessions; sessions without an owner are invisible; every route with `{session_id}` (list read from the OpenAPI document) answers another doctor 404 `session_not_found` and leaves the report version, utterances and exports unchanged; another doctor's upload is neither stored nor counted against the cap; the owner keeps full access. A token without a usable `sub` is 401. `tests/api/test_assign_session_owner.py` covers the one-off assign command (only unowned rows, idempotent, blank owner refused).
- Accounts and admin (D108, `test_account_gate.py`, `test_admin_accounts.py`, `test_admin_overview.py`, `test_import_auth0_users.py`, `tests/unit/test_directory.py`): every protected route refuses locked and unregistered accounts and every admin route refuses a doctor (both lists come from the OpenAPI document); a lock works on the next request; self-lock is refused; each Auth0 failure leaves the account unchanged; no patient data or Auth0 ID in admin answers; no email in logs. Auth0 is replaced by `httpx.MockTransport` or `MockDirectory`.
- Value only from evidence: hand-crafted LLM output with an invented value, a quote not in the transcript, or a wrong utterance id → rejected and listed.
- Wrong field binding: "LVIDd 48 mm, LVIDs 32 mm" with candidate `lvids = 48` → rejected; `lvids = 32` → pass.
- Text not verbatim: "hở van hai lá nhẹ" with text "vừa" → rejected (`text_not_in_quote`); a text differing only in case/spacing is stored as the utterance's own characters; conclusions get a capital first letter (D38).
- Options: an option code of another field, or two options for an enum field → rejected (`option_invalid`). Which row a statement belongs to is not checked (D72).
- Number with no field name before it ("Chỉ số Ế là 55%") → applied as `uncertain` with `binding_unverified` (D73).
- Unverifiable binding: "LVIDd và LVIDs lần lượt 48 và 32" → applied as `uncertain` with `binding_unverified`.
- Unit: "4,8 cm" or "4,8cm" → 48 mm with original kept; unit given as a word ("phần trăm") → accepted; "LVIDd 48" without unit → `uncertain` + `unit_missing`; a unit of another kind → rejected.
- Manual edit then new dictation with a different value → manual kept, conflict set.
- Two dictated values → latest shown with info warning `earlier_value_differs`, not blocking (D74). Two disagreeing enum candidates in one utterance → later option as `uncertain` (D75). Conclusions accumulate across utterances (D75).
- Sessions created before S2b (3-field state, S2a-shaped stored results) still load, and a new utterance fills new fields.
- Rejected values: a rejection superseded by a newer accepted value of the same field is listed under "Lịch sử"; others under "Cần xem"; the list survives a reload.
- Excluding the only evidence utterance → field back to `unrecorded`.
- Silent utterance (high no-speech) → excluded, report unchanged.
- Invalid LLM output / provider error → report unchanged, run recorded as failed.
- Finalize with stale version → 409; with conflicts, pending/failed utterances, or without blank acknowledgement → rejected with a specific code.
- Utterance basis: new transcript saved but extraction failed → finalize rejected; excluding that utterance → finalize allowed without a new extraction.
- Extraction concurrency: utterance excluded during its LLM call → result stored but not used (D69); manual edit during the call → kept.
- Edit after finalize → status "Đã sửa sau khi xuất"; finalize again creates a second export; the first export still downloads unchanged.
- Export snapshot: editing Section I after export does not change the stored snapshot or file.
- Upload retry with the same seq → one utterance.
- Daily cap reached → 429 `daily_cap_reached` before any provider call; rejected uploads, repeat `seq`, retry and extraction do not count; the count resets each Vietnam day; parallel uploads never exceed the cap (D86).
- Delete session → DB rows and stored audio/exports removed; a storage failure removes no rows and a retry succeeds; unknown id → 404.
- History list: status, utterance count, `updated_at`; search ignores case and accents (`đ`), treats `%` and `_` literally and follows a Section I rename; `limit` is validated.
- Two sessions in parallel → no cross-session data.

## 5. Evaluation metrics (scripts/eval)

Latest report: `docs/eval/2026-12-21-s2.md` (full-01: 22 matched, 0 missing/wrong; full-02: 15 matched, missing `fs` and `chambers`, wrong `lvef`; WER 0.27–0.28). Groq `whisper-large-v3` allows 10 requests per minute and 100 per day, so `scripts.eval` waits 7 s between ASR calls (`--pause`).
- ASR: WER per utterance and overall (document Vietnamese normalization: lowercase, punctuation removed, numbers normalized); abbreviation recognition rate.
- Extraction: field precision/recall vs `expected.json`; numeric+unit accuracy; option/text accuracy; unsupported-value count (target 0); candidates dropped by guardrails.
- Latency: p50/p95 for ASR and extraction; utterance duration.
- Workflow (manual demo runs): time from last utterance to finalize; number of manual edits (from `extraction_runs` vs exported snapshot).
- Always report raw counts, denominators, model ids, prompt version and date.

## 6. Release gate for the demo
All automated tests pass; zero unsupported values on the fixture set; all finalize/session tests pass; known limitations listed in HANDOFF.md. Not proof of clinical safety.

## S5-UI1 history regression checks

- Seed sessions with identical creation times. Compare both pages with the expected order by ID and verify the filtered count, invalid page/limit, and an empty page beyond the end.
- Resolve searches and page requests out of order. The current query and page own the rendered result. Verify the debounce resets a search to page 1.
- Exercise a double confirm, a recoverable 502, and a 404. Confirm a successful deletion refreshes the active search and moves from an empty last page to the preceding page.
- Return a 429 before upload storage or recognition. Verify one attempt, the server message in the failed row, and progress for the next item. Check that connection errors and 5xx responses retain the existing retry policy.
- Run the local smoke with mock providers, disposable PostgreSQL, and local storage. Seed 21 synthetic sessions, check home redirect and both pages at 1280 px and 390 px, exercise accent-insensitive search, and include the delete/finalize status flow. Production cleanup verification belongs to S5-QA1.
