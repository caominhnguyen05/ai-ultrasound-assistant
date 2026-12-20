# S2a — Per-utterance extraction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: PROPOSED (awaiting user approval).

**Goal:** Each utterance is sent to the LLM alone, exactly once when it is new. Its checked result is stored with the utterance, and the report is rebuilt from the stored results of all included utterances. This removes the silent omission seen in the S1 browser check (EF 32 of utterance 5 dropped when all utterances went in one call).

**Architecture:** The endpoint `POST /api/sessions/{id}/extract` and its response stay the same. The service changes from "one LLM call over all included utterances" to:
1. Snapshot the included utterances that still need extraction (`extract_status` is `pending` or `failed`).
2. Call the LLM once per utterance, outside any transaction (D46 kept).
3. Run guardrails on that utterance only.
4. In one short locked transaction, store each result on its utterance and rebuild the report from all stored results.

Merge becomes a pure rebuild: the highest seq wins, and within one utterance the value spoken last (later quote position) wins. Manual fields are untouched, and D64 is recomputed. The frontend only changes how it treats failure outcomes.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL JSONB, pytest; Next.js 16, Vitest + Testing Library.

**Spec:** `docs/SPEC.md` §5 (extraction pipeline) and `docs/DECISIONS.md` (D43–D46, D64). The new decision D65 is introduced by this plan (Task 7). Background: HANDOFF entries of 2026-12-19 (S1 browser check, F3 finding).

## Global Constraints
- Synthetic data only. Logs contain no transcript text, quotes, field values or patient fields.
- No DB connection may be held while the LLM is called (D46; `test_llm_called_without_open_connection`).
- The provider stays behind `Extractor`. Default tests run offline with `MockExtractor` and `MockASR`. Real-provider tests are marked `real` and run only with `RUN_REAL=1`.
- Guardrail-rejected values are never applied; they are listed (D43). Manual fields are never overwritten by dictation.
- Prompt stays `extract_v1` (`PROMPT_VERSION`). The field set stays at 3 fields (lvidd, lvids, lvef). S2b adds the full form.
- Endpoint paths and response models do not change; `frontend/openapi.json` must not drift (`test_openapi_drift`).
- No new dependencies. UI copy in Vietnamese, code and docs in English.
- Never modify `docs/templates/ultrasound_report_template.docx`.

## Review Focus
1. **Candidate tagged with another utterance's id:** the LLM returns a candidate whose `utterance_id` is not the utterance sent. It must be rejected (`schema`), never applied. Test: `test_candidate_for_other_utterance_is_rejected` (Task 3).
2. **Utterance excluded while its LLM call runs:** its result is stored but not used, and the report does not include it. Test: `test_utterance_excluded_during_call_is_not_used` (Task 3).
3. **Same field twice in one utterance** ("EF 60%, à nhầm, EF 58%"): the value spoken later wins, even when the LLM lists it first. Test: `test_later_value_in_same_utterance_wins` (Task 3), `test_rebuild_same_seq_later_quote_wins` (Task 2).
4. **One of several pending utterances fails at the provider:** the others are applied. The failed one stays out of the basis, so the stale banner shows, and "Thử lại" re-sends only that one. Test: `test_failed_utterance_retried_alone_and_others_kept` (Task 3).
5. **Utterance with no measurements** (personal talk, utterance #8 in the S1 check): it is marked done, enters the basis, changes no field and triggers no stale banner. Test: `test_utterance_without_values_is_marked_done` (Task 3).

---

### Task 1: Store extraction state on utterances (migration 0003)

**Files:**
- Create: `backend/alembic/versions/0003_utterance_extraction.py`
- Modify: `backend/app/storage/models.py` (`UtteranceRow`)
- Test: `backend/tests/api/test_utterances.py`

**Interfaces:**
- Produces: `UtteranceRow.extract_status: Mapped[str]` (`"pending" | "done" | "failed"`, server default `'pending'`, not null) and `UtteranceRow.extract_result: Mapped[dict | None]` (JSONB, null until the first successful extraction). Existing rows get `pending`, so they are re-extracted one by one on the next `/extract`.

- [ ] **Step 1: Write the failing test**

```python
def test_new_utterance_awaits_extraction(env):  # use the file's existing upload helper and fixture
    app, client, sid = env
    upload(client, sid)
    with app.state.engine.connect() as conn:
        row = conn.execute(text("SELECT extract_status, extract_result FROM utterances")).one()
    assert tuple(row) == ("pending", None)
```

- [ ] **Step 2: Run it.** `cd backend && .venv/Scripts/python -m pytest tests/api/test_utterances.py -q` → Expected: FAIL (`column "extract_status" does not exist`).
- [ ] **Step 3: Implement.** Migration `0003_utterance_extraction` (down_revision `0002_s1_core`): `add_column` for both columns (`server_default=sa.text("'pending'")`), downgrade drops both. Add the two mapped columns to `UtteranceRow` (`server_default="pending"`).
- [ ] **Step 4: Run it again** → Expected: PASS. Then `pytest -q` → all pass.
- [ ] **Step 5: Commit** `git add backend/alembic/versions/0003_utterance_extraction.py backend/app/storage/models.py backend/tests/api/test_utterances.py && git commit -m "Store per-utterance extraction state (migration 0003)"`

### Task 2: Pure report rebuild from per-utterance results

**Files:**
- Create: `backend/app/domain/utterance_result.py`
- Modify: `backend/app/domain/merge.py`
- Test: `backend/tests/unit/test_merge.py` (rewrite the `merge_accepted` tests against `rebuild_report`), `backend/tests/unit/test_utterance_result.py`

**Interfaces:**
- Consumes: `AcceptedValue`, `RejectedCandidate`, `RejectReason` (`app.ai.guardrails`); `ReportState`, `FieldValue`, `Evidence` (`app.domain.report`); existing `_flag_newer_rejections` (D64).
- Produces:
  - `@dataclass(frozen=True) class UtteranceResult: utterance_id: str; seq: int; text: str; accepted: list[AcceptedValue]; rejected: list[RejectedCandidate]`
  - `def result_to_json(accepted: list[AcceptedValue], rejected: list[RejectedCandidate]) -> dict`, which gives `{"accepted": [...], "rejected": [...]}` with plain dicts and reason as a string.
  - `def result_from_json(data: dict, *, utterance_id: str, seq: int, text: str) -> UtteranceResult`
  - `def rebuild_report(state: ReportState, results: Sequence[UtteranceResult]) -> ReportState`. It returns a new state and does not mutate its input. `merge_accepted` stays until Task 3 removes its last caller.

Rebuild rule:
- Per field, the winner is the accepted value with the highest `(seq, position)`. `position` is the index of the normalized quote in the normalized utterance text (casefold, whitespace collapsed, like `guardrails._norm`), and `-1` counts as `0`.
- Winner present: the field becomes `FieldValue(status="recorded", source="dictation", value, unit, original, evidence=[winner])`, with `original` taken as in today's `_spoken_number`.
- No winner and current `source == "dictation"`: reset to `FieldValue()` (unrecorded). This is D44: all evidence utterances are gone.
- `source in ("manual", "default")`: untouched.
- Then apply `_flag_newer_rejections` with `seq_by_utterance` built from `results`.

- [ ] **Step 1: Write the failing tests.** In `test_merge.py`, keep the existing cases rewritten for `rebuild_report`: sets value, unit, original and evidence; keeps a decimal as spoken; latest seq wins; unmentioned fields stay unrecorded; manual never overwritten; input not mutated; and the four D64 cases. Add:

```python
def test_rebuild_same_seq_later_quote_wins():
    text = "EF 60%, à nhầm, EF 58%"
    r = UtteranceResult("u1", 1, text, [acc("lvef", 58, "EF 58%", unit="%"), acc("lvef", 60, "EF 60%", unit="%")], [])
    assert rebuild_report(base_state(), [r]).fields["lvef"].value == 58

def test_rebuild_resets_dictated_field_without_supporting_result():
    first = rebuild_report(base_state(), [UtteranceResult("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")], [])])
    assert rebuild_report(first, []).fields["lvidd"].status == "unrecorded"
```

In `test_utterance_result.py`, `test_result_json_round_trip` asserts that `result_from_json(result_to_json(a, r), utterance_id="u1", seq=1, text=t)` returns equal `accepted` and `rejected` lists (reason restored as `RejectReason`).
- [ ] **Step 2: Run them.** `.venv/Scripts/python -m pytest tests/unit/test_merge.py tests/unit/test_utterance_result.py -q` → Expected: FAIL (import errors).
- [ ] **Step 3: Implement** `utterance_result.py` and `rebuild_report` in `merge.py` as specified.
- [ ] **Step 4: Run them again** → Expected: PASS. Then `pytest -q`, `ruff check .`, `ruff format --check .` → clean.
- [ ] **Step 5: Commit** `git commit -m "Rebuild the report from per-utterance results"`

### Task 3: Extraction service per utterance

**Files:**
- Modify: `backend/app/services/extraction.py` (`run_extraction`), `backend/app/ai/extract/mock.py` (scripted candidates filtered to the utterances received), `backend/app/domain/merge.py` (remove `merge_accepted`)
- Test: `backend/tests/api/test_extraction.py`, `backend/tests/unit/test_extractors.py`

**Interfaces:**
- Consumes: Task 1 columns; Task 2 `UtteranceResult`, `result_to_json`, `result_from_json`, `rebuild_report`; `apply_guardrails(candidates, {uid: text}, registry)`.
- Produces: `run_extraction(factory, extractor, registry, session_id) -> ExtractResponse`, with the signature unchanged.

Behavior:
1. **Snapshot** (short read): included, `asr_status="done"`, non-blank utterances, ordered by seq. `todo` = those with `extract_status != "done"`. If `todo` is empty: outcome `noop`, no LLM call, no run row, report unchanged.
2. **LLM calls:** for each `todo` utterance in seq order, one `extractor.extract([that utterance], registry)` with no connection held, then guardrails with only that utterance's text. A candidate tagged with another utterance id is rejected as `schema`. `ExtractorError` is recorded as that utterance's failure, and the loop continues with the next utterance.
3. **One transaction:**
   - Lock the report `FOR UPDATE`.
   - Successes: `extract_status="done"`, `extract_result=result_to_json(...)`. Failures: `extract_status="failed"`.
   - One `extraction_runs` row per LLM call (`basis=[uid]`, `base_version` from the snapshot, outcome `applied` / `failed_provider` / `failed_schema`, `raw_output`, `rejected`, `model`, `prompt_version`, `latency_ms`).
   - Re-read the **current** included, done, non-blank utterances with `extract_status="done"` and rebuild the state from their stored results.
   - New basis = their ids, sorted. If the state or basis changed: `version+1`, `utterance_basis=basis`, and set `result_version` on the success rows. Failure rows keep `result_version=None`.
4. **Response:**
   - Outcome: `failed_provider` if any call failed at the provider, else `failed_schema` if any failed on schema, else `applied` if the version changed, else `noop`.
   - `report` is the current report.
   - `rejected` is all stored rejected candidates of the current basis, in seq order.
   - `discarded_stale` is no longer produced (the literal stays in the response type).
5. **Logs:** session id, outcome, counts and latency only.

- [ ] **Step 1: Write the failing tests** in `test_extraction.py`.
  - **Replace** `test_stale_run_is_discarded` with `test_utterance_excluded_during_call_is_not_used`: `on_call` sets `included=false`, and the response gives `outcome == "noop"`, `version == 1`, `lvidd` unrecorded, `extract_status == "done"` in the DB.
  - **Update** `test_newer_rejected_value_keeps_old_value_with_warning`, which works once the mock filters scripted candidates by utterance.
  - **Add:**
    - `test_each_utterance_extracted_alone`: upload 1, extract, upload 2, extract. Then `[[u.id for u in call] for call in extractor.received] == [[id1], [id2]]`, and the version is 3.
    - `test_second_extract_without_new_utterance_is_noop`: there is no second LLM call, and the outcome is `noop`.
    - `test_failed_utterance_retried_alone_and_others_kept`: u1 with the default mock is applied. Then u2 with `MockExtractor(fail_kind="provider")` gives `failed_provider`, u1 values kept, `utterance_basis == [id1]`, and u2 `extract_status == "failed"`. Then the default mock gives `applied`, the extractor receives only u2, and the basis is `{id1, id2}`.
    - `test_later_value_in_same_utterance_wins`: ASR `"EF 60%, à nhầm, EF 58%"`, and scripted candidates listing 58 before 60, so `lvef == 58`.
    - `test_candidate_for_other_utterance_is_rejected`: the scripted candidate uses a foreign `utterance_id` that also exists in the session. It is rejected, does not end up in any field, and the rejected list contains `("lvidd", "schema")`.
    - `test_utterance_without_values_is_marked_done`: ASR `"Tôi tên là A, hôm nay trời đẹp"` gives `applied`, the basis contains it, all three fields are unrecorded, and `extract_status == "done"`.
    - `test_rejected_lists_all_included_utterances`: u1 has a rejected candidate, and u2 is clean. The response after u2 still lists u1's rejected candidate.
  - `test_extractors.py`: `test_mock_scripted_candidates_filtered_by_utterance`.
- [ ] **Step 2: Run them.** `.venv/Scripts/python -m pytest tests/api/test_extraction.py tests/unit/test_extractors.py -q` → Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the service, the mock filter, and remove `merge_accepted` and its tests.
- [ ] **Step 4: Run** `pytest -q`, `ruff check .`, `ruff format --check .` → Expected: all pass. That includes `test_openapi_drift` with no change to `openapi.json`, plus `test_llm_called_without_open_connection`, `test_section_i_never_sent_to_extractor` and `test_logs_have_no_transcript_or_values`.
- [ ] **Step 5: Commit** `git commit -m "Extract each utterance alone and rebuild the report (D65)"`

### Task 4: Frontend keeps partial progress on failure outcomes

**Files:**
- Modify: `frontend/lib/session/use-dictation-flow.ts` (`scheduleExtraction`)
- Test: `frontend/tests/use-dictation-flow.test.tsx`

**Interfaces:**
- Consumes: `ExtractResponse` (unchanged).
- Produces: on any resolved response, `report` and `rejected` are taken from the response. `reportStale` is `true` for `failed_provider`, `failed_schema` and `discarded_stale`, and `false` for `applied` and `noop`. A thrown error keeps the old report and sets stale, as today.

- [ ] **Step 1: Write the failing test.** Change the `it.each(["failed_provider","failed_schema","discarded_stale"])` case to resolve `extract(2, outcome)`, then expect `reportStale === true` **and** `report.version === 2`. Rename it to "outcome %s sets the stale flag and keeps the partial report".
- [ ] **Step 2: Run it.** `cd frontend && rm -rf .next node_modules/.vite; npx vitest run tests/use-dictation-flow.test.tsx` (rerun once if the first run after clearing reports "failed to find the current suite") → Expected: FAIL (version 1).
- [ ] **Step 3: Implement** the change in `scheduleExtraction`.
- [ ] **Step 4: Run** `npx vitest run`, `npm run lint`, `npm run build` → Expected: all pass. Then clear `.next` and `node_modules/.vite`.
- [ ] **Step 5: Commit** `git commit -m "Keep partial report progress when an utterance fails extraction"`

### Task 5: Real-provider check on the S1 browser transcripts

**Files:**
- Modify: `backend/tests/real/test_extractor_real.py`

**Interfaces:**
- Consumes: `OpenRouterExtractor`, `apply_guardrails`, `BROWSER_CHECK` (already in the file).

- [ ] **Step 1: Rewrite** `test_every_utterance_with_a_measurement_yields_accepted_values` to call `ex.extract([single utterance])` once per utterance and run the guardrails per utterance. Remove the `xfail` marker. Keep the 3 runs and the `missing=` print.
- [ ] **Step 2: Run it.** `cd backend && PYTHONUTF8=1 RUN_REAL=1 .venv/Scripts/python -m pytest -m real -s tests/real/test_extractor_real.py -q` → Expected: 3/3 runs with `missing=[]`. Record the actual counts whatever they are. If any expected value is still missing, stop and report it with the transcript; do not tune the prompt in this plan.
- [ ] **Step 3: Commit** `git commit -m "Real check: per-utterance extraction on the browser-check transcripts"`

### Task 6: Verify the Docker image (S1 leftover)

**Precondition:** the user starts Docker Desktop. If it is not running, record "skipped" in HANDOFF and continue.

- [ ] **Step 1:** `docker build -t ai-ultrasound-backend backend` → Expected: build succeeds.
- [ ] **Step 2:** `docker run --rm ai-ultrasound-backend python -c "from app.domain.fields import load_registry; print(sorted(load_registry().keys()))"` → Expected: `['lvef', 'lvidd', 'lvids']`. The command runs from `/srv`, where `config/` is copied.
- [ ] **Step 3:** No commit unless a fix is needed. Note the result in HANDOFF (Task 7).

### Task 7: Docs, PR and production check

**Files:**
- Modify: `docs/DECISIONS.md`, `docs/SPEC.md` §5.1 and §5.4, `docs/ARCHITECTURE.md` (utterances and extraction_runs rows), `docs/TASKS.md` (new "S2a" table: S2a-BE1 migration, S2a-BE2 rebuild + service, S2a-UI1 flow, S2a-QA1 production), `HANDOFF.md`, `docs/TESTING.md` (status counts)

- [ ] **Step 1: Decisions.** Add **D65** (CONFIRMED by the user on 2026-12-20, per-utterance extraction):
  - Each utterance is extracted alone once.
  - The result is stored on the utterance.
  - The report is rebuilt from the stored results of included utterances: highest seq wins, and within an utterance the later quote wins.
  - The run no longer discards on a changed utterance set.
  - `not_reconfirmed` (D44) is no longer produced, because stored results persist until their utterance is excluded.

  Mark D46 "(revised by D65)", as D51 was for D47. Do not change other statuses.
- [ ] **Step 2: SPEC.** Rewrite §5.1 to the per-utterance procedure above. In §5.4, state the rebuild rule and the within-utterance tie-break.
- [ ] **Step 3: Verification.** `pytest -q`, `ruff check .`, `ruff format --check .`, frontend `npx vitest run`, `npm run lint`, `npm run build`. Record the actual counts in TASKS, HANDOFF and TESTING.
- [ ] **Step 4: Commit.** Commit the docs and ask the user before pushing or opening a PR.
- [ ] **Step 5: Deploy order (user).**
  1. The user runs `alembic upgrade head` against Neon **before** the PR is merged. The two columns are additive with a default, so the running S1 code is unaffected.
  2. Then the user merges the PR.
  3. Then Render deploys.
- [ ] **Step 6: Production check.**
  - Run the five `fixtures/synthetic/s1/` clips through the production API in a new synthetic session, extracting after each upload. Expected: the same values as the 2026-12-19 re-run, with one LLM call per utterance in `extraction_runs`.
  - The user does a Chrome check with several utterances that repeat EF with different values. Expected: the latest EF is shown, and no earlier value persists silently.
  - Record both in HANDOFF and close S2a-QA1.

## Out of scope (S2b and later)
Full form fields and prompt v2 (S2b). Utterance include/exclude endpoint and ASR retry (S3). Showing per-utterance extraction status in the UI. Returning stored rejected values in `GET /sessions/{id}` (today they are lost on reload). Parallel LLM calls. Authentication.
