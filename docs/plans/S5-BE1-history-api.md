# S5-BE1 — History list, delete and daily cap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `s5-be1-history-api` from `main` after PR #39.

**Goal:** The backend can list sessions with a derived status, an utterance count and a last-updated time, and search them by patient name or code; it can delete a session with everything it owns (database rows and storage objects, D58); and it refuses new utterances once a daily cap is reached, before any provider call (D18, F15).

**Architecture:** `GET /api/sessions` already exists and returns a bare summary; it gains `status`, `utterance_count`, `updated_at` and two query parameters (`q`, `limit`). Search uses a normalised `sessions.search_key` column (lowercase, accents removed) kept in step with Section I edits. `DELETE /api/sessions/{id}` is a service that locks the report, deletes the storage objects first, then the session row (cascade). A new `usage_counters` table and one atomic upsert enforce the cap inside the upload transaction.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, pytest. No new dependency.

**Spec:** `docs/SPEC.md` §2.1, §4 (status), F01, F15; `docs/ARCHITECTURE.md` §3 (`sessions`, `usage_counters`), §4 (API table), env list (`DAILY_UTTERANCE_CAP`); `docs/DECISIONS.md` D18, D25, D49, D58, D83; `docs/TESTING.md`.

## Decisions this plan needs from the user
Proposed as **D86 (ASSUMED)**; each item is a default the user may change.

1. **List items** gain `status` (`draft` / `exported` / `edited_after_export`, derived as in SPEC §4), `utterance_count` (all recorded utterances of the session, including excluded ones) and `updated_at` (the report's `updated_at`: last report change). Order stays newest session first (`created_at` descending). The frontend maps `status` to "Nháp" / "Đã xuất" / "Đã sửa sau khi xuất".
2. **Search `q`:** substring match on patient name or patient code, ignoring case and Vietnamese accents (`đ` = `d`), so "nguyen" finds "Nguyễn". Leading and trailing spaces are ignored; empty means no filter; `%` and `_` are matched literally. Implemented with a stored `sessions.search_key`, not the `unaccent` extension, so tests run on any PostgreSQL.
3. **Paging:** `limit` (default 100, maximum 200), no cursor. The data volume is bounded by the daily cap, and the SPEC asks for no paging.
4. **Delete:** `DELETE /api/sessions/{id}` returns 204 and removes the session, utterances, report, extraction runs and exports (D58). It is a hard delete (`sessions.deleted_at` stays unused). The report row is locked first, so a delete waits for a running edit, extraction or finalize. Storage objects (every utterance audio key and export file key) are deleted before the rows. If any object fails to delete, the response is 502 `delete_storage_failed` and no row is removed, so the doctor can retry: deleting a missing object is not an error. Deleting is allowed in every status, including after export; the confirmation lives in the UI (S5-UI1).
5. **Daily cap:** new setting `DAILY_UTTERANCE_CAP`, default **200**, one cap for the whole deployment (there is no authentication, D17), counted per Vietnam calendar day (`today_vn()`). A new utterance upload counts once it is accepted (supported type, not empty, not too large, new `seq`). Counting and the row insert share one transaction, with an atomic upsert that only increments while the count is below the cap. Over the cap: 429 `daily_cap_reached`, no object stored, no row, no ASR call. A repeat upload of an existing `seq` is neither counted nor blocked. ASR retry and extraction do not count (they reprocess an utterance already counted). Deleting a session does not refund the count. An empty `DAILY_UTTERANCE_CAP=` in the environment means the default.
6. **Error codes:**

| Case | Code | HTTP | Vietnamese message |
|---|---|---|---|
| over the daily cap | `daily_cap_reached` | 429 | "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai." |
| storage object could not be deleted | `delete_storage_failed` | 502 | "Không xóa được tệp ghi âm hoặc tệp xuất. Vui lòng thử lại." |
| unknown session | `session_not_found` (existing) | 404 | existing |

## Global Constraints
- Synthetic data only. Logs carry session ids, counts and error codes only: never patient fields, names, codes or storage keys.
- Fail closed: a failed storage delete removes no row; an upload over the cap leaves no row, no object and no counter change.
- Search and status must never show a deleted session; after a delete, `GET /sessions/{id}` returns 404 and the list no longer contains it.
- No new dependency. `frontend/openapi.json` and `frontend/lib/api/schema.d.ts` are regenerated in the task that changes a schema (CI drift check): `python scripts/export_openapi.py > ../frontend/openapi.json`, then `npm run gen:api` in `frontend/`.
- Run from `backend/`: `.venv/Scripts/python -m pytest -q`, `ruff check .`, `ruff format --check .`. API tests need `TEST_DATABASE_URL` (CI provides PostgreSQL 16).
- The existing user-facing frontend keeps working: the new list fields are additions, the upload route only gains a 429 case.

## Review Focus
1. **Delete leaves nothing behind:** rows of all five tables and every storage object of the session are gone, and another session is untouched. Test `test_delete_removes_rows_and_objects` (Task 3).
2. **Storage failure on delete:** 502, every row still present, a retry succeeds. Test `test_delete_storage_failure_keeps_rows` (Task 3).
3. **Cap is checked before any provider call and counts only accepted uploads:** the mock ASR is not called over the cap; a rejected type, an empty file and a repeat `seq` do not count. Tests `test_over_cap_makes_no_asr_call`, `test_rejected_uploads_do_not_count` (Task 4).
4. **The counter rolls back with its row:** a concurrent duplicate `seq` (the existing `IntegrityError` path) does not leave a counted utterance without a row. Test `test_duplicate_seq_race_does_not_count_twice` (Task 4).
5. **Search edge cases:** accents, `đ`, case, `%` and `_` literal, whitespace-only `q`, a Section I rename updates what search finds. Tests in Task 1 and Task 2.

---

### Task 1: Search key, `usage_counters` table and settings

**Files:**
- Create: `backend/alembic/versions/0005_history.py`, `backend/app/domain/search.py`
- Modify: `backend/app/storage/models.py`, `backend/app/storage/repositories.py` (`create_session`), `backend/app/services/report_edits.py` (where `patient_name`/`patient_code` are copied), `backend/app/core/config.py`
- Test: `backend/tests/unit/test_search_key.py`, `backend/tests/api/test_sessions.py`, `backend/tests/unit/test_config.py` (extend if it exists, else create)

**Interfaces:**
- Produces: `search_key(name: str, code: str) -> str` in `app/domain/search.py`; `search_term(q: str) -> str` (same normalisation of the query, trimmed).
- Produces: `SessionRow.search_key: Mapped[str]` (text, not null, default `""`; no index, since `LIKE '%…%'` cannot use one and the table is small); `UsageCounterRow` (`usage_counters`: `day` date PK, `utterance_count` int not null default 0).
- Produces: `Settings.daily_utterance_cap: int = 200`; an empty environment value yields the default (a `field_validator(mode="before")`).
- Migration `0005_history`: add `sessions.search_key` (nullable first), backfill every row with `search_key(patient_name, patient_code)` in Python, set not null; create `usage_counters`. Downgrade drops both.

- [ ] **Step 1: Write the failing tests.**
  - `test_search_key_ignores_case_and_accents`: `search_key("Nguyễn Văn Đức", "BN-01")` contains `"nguyen van duc"` and `"bn-01"`; `search_term("  ĐỨC ")` is `"duc"`.
  - `test_search_key_joins_name_and_code_with_a_separator_that_cannot_match_across`: a query made of the end of the name and the start of the code does not match (use a `"\n"` separator and never put it in a term).
  - `test_create_session_stores_search_key` and `test_section_i_edit_updates_search_key` (API tests reading `SessionRow.search_key` through `db_app`).
  - `test_daily_cap_setting_defaults_and_accepts_empty`: unset and `""` give 200; `"5"` gives 5.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/unit/test_search_key.py tests/unit/test_config.py -q` → FAIL.
- [ ] **Step 3: Implement** the module, model columns, migration, the two write sites (`create_session`, the Section I copy in `report_edits.py`) and the setting. Normalise with `unicodedata.normalize("NFKD")`, drop combining marks, map `đ`/`Đ` to `d`, `casefold()`.
- [ ] **Step 4: Run** the unit tests → PASS; with `TEST_DATABASE_URL`, the API tests and `tests/api/test_health_db.py` pass (it runs `alembic upgrade head`); `alembic downgrade -1` then `upgrade head` round-trips on the test database.
- [ ] **Step 5: Commit** `Add the search key, usage counters and cap setting (S5-BE1)`.

---

### Task 2: Session list with status, count, updated time and search

**Files:**
- Modify: `backend/app/api/schemas.py` (`SessionSummary`), `backend/app/storage/repositories.py` (`list_sessions`), `backend/app/api/routes/sessions.py`
- Modify (generated): `frontend/openapi.json`, `frontend/lib/api/schema.d.ts`
- Test: `backend/tests/api/test_sessions.py`

**Interfaces:**
- Consumes: `search_term(q)` (Task 1).
- Produces: `SessionSummary` adds `status: Literal["draft","exported","edited_after_export"]`, `utterance_count: int`, `updated_at: datetime`.
- Produces: `list_sessions(db, q: str | None = None, limit: int = 100) -> list[SessionSummary]`; route `GET /sessions?q=&limit=` with `limit` validated 1–200 (422 otherwise).

- [ ] **Step 1: Write the failing tests:**
  - `test_list_has_status_count_and_updated_at`: a new session is `draft` with 0 utterances; after uploading two clips the count is 2; after `finalize` it is `exported`; after an edit it is `edited_after_export` and `updated_at` moved forward.
  - `test_search_by_name_or_code`: `q` finds by name and by code, case-insensitively, and returns newest first.
  - `test_search_ignores_accents_and_d_bar`: `q=nguyen` and `q=duc` find "Nguyễn Văn Đức".
  - `test_search_treats_wildcards_literally`: sessions "A_B" and "AXB": `q=A_B` finds one; `q=%` finds none.
  - `test_blank_query_lists_everything` (`q=` and `q=%20`).
  - `test_rename_changes_what_search_finds`: patch Section I name, the old name no longer matches, the new one does.
  - `test_limit_is_applied_and_validated`: `limit=1` returns one item; `limit=0` and `limit=201` return 422.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/api/test_sessions.py -q` → FAIL.
- [ ] **Step 3: Implement** the query: join reports, left join a grouped utterance count, `WHERE search_key LIKE '%' || :term || '%' ESCAPE '\'` with `%`, `_` and `\` in the term escaped, order by `created_at` desc, `limit`. Status from `reports.exported_version` and `reports.version`. Keep the existing `deleted_at IS NULL` filter (harmless; the column stays unused).
- [ ] **Step 4: Run** the file → PASS; regenerate `openapi.json` and `schema.d.ts`; `.venv/Scripts/python -m pytest -q` (the drift test) → PASS.
- [ ] **Step 5: Commit** `List sessions with status, count and search (S5-BE1)`.

---

### Task 3: Delete a session with its storage objects

**Files:**
- Create: `backend/app/services/session_delete.py`
- Modify: `backend/app/api/routes/sessions.py`
- Modify (generated): `frontend/openapi.json`, `frontend/lib/api/schema.d.ts`
- Test: `backend/tests/api/test_session_delete.py`

**Interfaces:**
- Consumes: `lock_report(db, session_id)`, `AudioStore.delete(key)`, `AudioStoreDep` (`app/api/deps.py`).
- Produces: `delete_session(db: Session, store: AudioStore, session_id: uuid.UUID) -> None`; route `DELETE /sessions/{session_id}` → 204; `AppError("delete_storage_failed", …, 502)`.

- [ ] **Step 1: Write the failing tests** (helpers as in `test_finalize.py`, `LocalAudioStore(tmp_path)`):
  - `test_delete_removes_rows_and_objects` (Review Focus 1): a session with two utterances, an extraction run and two exports; after `DELETE`, 204, no rows in `sessions`, `utterances`, `reports`, `extraction_runs`, `exports` for it, every audio and export file gone from the store, a second session untouched.
  - `test_delete_storage_failure_keeps_rows` (Review Focus 2): a store whose `delete` raises for one key → 502 `delete_storage_failed`, all rows still there; with a working store the retry returns 204.
  - `test_delete_unknown_session_is_404` and `test_deleted_session_is_gone`: `GET /sessions/{id}` is 404 and the list no longer has it; deleting twice gives 404 the second time.
  - `test_delete_works_in_every_status`: a draft, an exported and an edited-after-export session all delete.
  - `test_delete_log_has_no_patient_data` (caplog): the log lines carry the session id and counts only.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/api/test_session_delete.py -q` → FAIL.
- [ ] **Step 3: Implement** inside one `with db.begin()`: `lock_report` → read `audio_key` of the utterances and `file_key` of the exports → `store.delete` for each (first failure raises `delete_storage_failed` and rolls back, deleting the remaining keys is skipped) → `db.delete(session_row)` (database cascade removes the rest). Log `session deleted objects=%d`.
- [ ] **Step 4: Run** the file → PASS; regenerate the OpenAPI files; the whole suite → PASS.
- [ ] **Step 5: Commit** `Delete a session with its audio and exports (S5-BE1)`.

---

### Task 4: Daily utterance cap

**Files:**
- Modify: `backend/app/api/routes/utterances.py`, `backend/app/storage/repositories.py` (or a new small `usage.py` next to it), `.env.example`
- Test: `backend/tests/api/test_utterances.py`, `backend/tests/api/test_daily_cap.py`

**Interfaces:**
- Consumes: `Settings.daily_utterance_cap`, `today_vn()`, `UsageCounterRow` (Task 1).
- Produces: `take_daily_slot(db: Session, day: date, cap: int) -> bool` (one atomic `INSERT … ON CONFLICT (day) DO UPDATE SET utterance_count = usage_counters.utterance_count + 1 WHERE usage_counters.utterance_count < :cap RETURNING utterance_count`; `False` when no row is returned).
- Produces: `AppError("daily_cap_reached", …, 429)` raised by `upload_utterance` before `store.put` and before `asr.transcribe`.

- [ ] **Step 1: Write the failing tests** (the cap is set small through `Settings(daily_utterance_cap=2)`):
  - `test_over_cap_makes_no_asr_call` (Review Focus 3): two uploads succeed, the third returns 429 `daily_cap_reached` with the Vietnamese message; the counting ASR double was called twice; no third row, no third object.
  - `test_rejected_uploads_do_not_count`: an unsupported type (415), an empty file (422) and an oversized file (413) leave the counter unchanged.
  - `test_repeat_seq_is_not_counted_or_blocked`: re-uploading `seq=1` at the cap returns 200 with the existing utterance.
  - `test_duplicate_seq_race_does_not_count_twice` (Review Focus 4): force the `IntegrityError` path (insert the same `seq` from a second session handle before the commit) and check the counter equals the number of rows.
  - `test_cap_resets_each_vietnam_day`: with `today_vn` patched to the next day, uploads are accepted again; yesterday's row is unchanged.
  - `test_retry_and_extraction_do_not_count`: ASR retry and `/extract` at the cap succeed and leave the counter unchanged.
  - `test_delete_does_not_refund`: deleting a session does not lower the day's count.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/api/test_daily_cap.py -q` → FAIL.
- [ ] **Step 3: Implement** `take_daily_slot` and call it in `upload_utterance` after the idempotency lookup, the type, empty and size checks, and in the same transaction as `db.add(row)` (before the `commit`). On `False`: `db.rollback()` and raise. Keep the existing `IntegrityError` rollback, which also rolls back the counter. Fill `DAILY_UTTERANCE_CAP=200` in `.env.example`? The file holds names only, so keep it as a name and document the default 200 in the comment.
- [ ] **Step 4: Run** the new file and `tests/api/test_utterances.py` → PASS; the whole suite → PASS; `ruff check .` and `ruff format --check .` → clean.
- [ ] **Step 5: Commit** `Enforce the daily utterance cap before any provider call (S5-BE1)`.

---

### Task 5: Records

**Files:**
- Modify: `docs/DECISIONS.md` (D86), `docs/TASKS.md`, `HANDOFF.md`, `docs/ARCHITECTURE.md` (API table: `GET /sessions?q=&limit=` fields, `DELETE` behaviour; `sessions.search_key`), `docs/TESTING.md` (history, delete and cap cases)

- [ ] **Step 1:** Add D86 (ASSUMED) with the six items above, marked as approved by the user once they approve the plan.
- [ ] **Step 2:** Mark S5-BE1 DONE in `docs/TASKS.md` with the real test counts; add the HANDOFF entry, including the deploy order (see Known limits).
- [ ] **Step 3: Commit** `Record D86 and S5-BE1 status`.

## Closing checks
- `.venv/Scripts/python -m pytest -q`, `ruff check .`, `ruff format --check .` from `backend/`; frontend `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build` (the generated types must still compile).
- A manual run against a local backend: create two sessions, search with and without accents, delete one and confirm its audio file is gone from the local store; set `DAILY_UTTERANCE_CAP=1` and upload twice.

## Known limits
- **Deploy order:** the migration adds a NOT NULL column after a backfill and a new table, so the running code is unaffected. The user applies `alembic upgrade head` on Neon (`0004_exports -> 0005_history`) before merging, as for `0004`.
- An upload that is storing its audio while the session is deleted can leave one orphan object: `AudioStore` has no prefix listing, so the delete removes the keys it knows from the database. The orphan is private, holds synthetic audio and is not reachable through the API. A cleanup job is out of scope.
- The cap is global, not per user (D17: no authentication). Anyone with the link can use the day's allowance; the provider spending limits (D18) remain the second guard.
- The frontend does not yet handle 429 or show history; that is S5-UI1 (the upload queue must treat `daily_cap_reached` as non-retryable and show its message).
