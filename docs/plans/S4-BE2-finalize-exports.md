# S4-BE2 — Finalize endpoint and exports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `s4-finalize-exports` from `main` after PR #34.

**Goal:** `POST /api/sessions/{id}/finalize` checks the SPEC §6 preconditions, stores a snapshot export, renders the DOCX with `render_docx`, puts it in object storage and returns the export. `GET /api/sessions/{id}/exports/{eid}` downloads any stored export unchanged.

**Architecture:** A new `exports` table holds one row per finalize (snapshot JSON, version, storage key). A service `app/services/finalize.py` runs everything in one short transaction on the locked report row: it checks the preconditions, inserts the export, renders from the snapshot, uploads, then sets `exported_version`. A failed render or upload rolls the transaction back. The existing `AudioStore` stores the DOCX under a key built from ids only, and gets one new method for download links that name the file. The session detail gains `exports` and the report gains `exported_version`, so the UI can derive "Nháp" / "Đã xuất" / "Đã sửa sau khi xuất" (SPEC §4).

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, boto3 (already present), pytest. No new dependency.

**Spec:** `docs/SPEC.md` §2.4, §2.5, §4 (status), §6, F10–F13; `docs/ARCHITECTURE.md` (data model `exports`, API table, concurrency paragraph); `docs/DECISIONS.md` D45, D47, D49, D51, D56, D59, D82; `docs/TESTING.md` (finalize and export cases).

## Decisions this plan needs from the user
Proposed as **D83 (ASSUMED)**; each item is a default the user may change.

1. **Filename:** `phieu-sieu-am-tim_<patient_code>_<yyyymmdd>_v<version>.docx` (SPEC §6). `patient_code` comes from the snapshot's Section I. It is made ASCII-safe: Vietnamese accents removed (`đ`→`d`), every run of characters outside `A-Za-z0-9-` becomes one `-`, at most 40 characters, and `khong-ma` if nothing remains. `yyyymmdd` is the snapshot's `exam_date`. The patient code appears only in the download filename, never in the storage key or logs.
2. **Download:** `GET /exports/{eid}` answers `307` to a presigned S3 URL valid 300 s (the audio TTL), signed with `Content-Disposition: attachment; filename="…"` and `Cache-Control: private, no-store`. With local storage it streams the file with the same headers. The finalize response returns the export metadata; the client then opens the GET URL.
3. **Repeat finalize of the same version** (double click, retry after a lost response): when `exported_version == version` and the request passes the checks, the server returns the latest export of that version and creates nothing. One export per version.
4. **Out-of-range numbers** (`range` warning, values like `1e300`) do not block finalize (SPEC F10) and print as stored (D82). No new check.
5. **Error codes**, checked in SPEC §6 order, first failure wins:

| Check | Code | HTTP |
|---|---|---|
| `expected_version` differs | `stale_version` (existing) | 409 |
| any field has `conflict` | `conflict_unresolved` | 409 |
| an included utterance is `pending` (incl. expired retry lease) or `failed` | `utterances_not_ready` | 409 |
| included transcribed non-blank set ≠ `utterance_basis` | `report_out_of_sync` | 409 |
| an `unrecorded` field exists and `blank_fields_acknowledged` is false | `blank_fields_not_acknowledged` | 422 |
| renderer raises `ExportError` | `export_render_failed` | 500 |
| storage `put` raises | `export_storage_failed` | 502 |
| `eid` unknown or belongs to another session | `export_not_found` | 404 |

## Global Constraints
- Synthetic data only. Logs carry ids, version, outcome and error codes only: never patient fields, field values or the filename.
- Fail closed: any failed check or step leaves no export row and `exported_version` unchanged.
- The export is the exact current version: the snapshot is `reports.state` as locked, rendered with `render_docx(ReportState.model_validate(snapshot))`. Old exports are re-downloaded as stored, never re-rendered (SPEC §6).
- Finalize does not change `reports.version` or `reports.state`.
- Storage key: `sessions/{session_id}/exports/{export_id}.docx`, content type `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
- No new dependency. `frontend/openapi.json` and `frontend/lib/api/schema.d.ts` are regenerated in the same task as the schema change (CI drift checks).
- Run from `backend/`: `.venv/Scripts/python -m pytest -q`, `ruff check .`, `ruff format --check .`. API tests need `TEST_DATABASE_URL` (CI provides PostgreSQL 16).

## Review Focus
1. **Double finalize of one version** (double click or retry): exactly one export row. Test `test_repeat_finalize_returns_the_same_export` (Task 2).
2. **Upload failure:** no export row, `exported_version` unchanged, a later finalize succeeds. Test `test_storage_failure_leaves_nothing` (Task 2).
3. **Utterance readiness edge cases:** an included utterance with ASR done but `extract_status=failed` blocks as `report_out_of_sync`; an excluded failed utterance does not block; a no-speech utterance (ASR done, empty text) does not block; an expired retry lease counts as failed. Test `test_utterance_readiness_cases` (Task 2).
4. **Edit after export:** the stored snapshot and file do not change; `exported_version < version`; finalizing again creates a second export and the first still downloads byte for byte. Test `test_edit_after_export_keeps_old_export` (Task 3).
5. **Session mismatch:** an export id of another session returns `export_not_found`. Test `test_export_of_other_session_is_not_found` (Task 3).

---

### Task 1: `exports` table and storage download links

**Files:**
- Create: `backend/alembic/versions/0004_exports.py`
- Modify: `backend/app/storage/models.py`, `backend/app/storage/audio_store.py`
- Test: `backend/tests/unit/test_audio_store.py`, `backend/tests/unit/test_export_filename.py`
- Create: `backend/app/export/filename.py`

**Interfaces:**
- Produces: `ExportRow` (`exports`: `id` uuid PK default uuid4, `session_id` uuid FK `sessions.id` ON DELETE CASCADE indexed, `version` int, `snapshot` JSONB, `file_key` text, `created_at` timestamptz default now()). Migration `0004_exports`, down revision `0003_utterance_extraction`.
- Produces: `AudioStore.download(key: str, filename: str) -> Path | str` on the protocol, `LocalAudioStore` (returns the checked path, `FileNotFoundError` if missing) and `S3AudioStore` (presigned GET with `ResponseContentDisposition=f'attachment; filename="{filename}"'`, `ResponseCacheControl="private, no-store"`, `ExpiresIn=AUDIO_URL_TTL_SECONDS`).
- Produces: `export_filename(snapshot: ReportState, version: int) -> str` in `app/export/filename.py`.

- [ ] **Step 1: Write the failing tests.**
  - `test_s3_download_signs_an_attachment`: with a mocked client, `download("k.docx", "a.docx")` returns the presigned URL and `generate_presigned_url` was called with the three params above.
  - `test_local_download_returns_the_file` and missing file raises `FileNotFoundError`.
  - `test_export_filename`: code `"QA-S3-001"`, exam date 2026-12-21, version 7 → `phieu-sieu-am-tim_QA-S3-001_20261221_v7.docx`; code `"Mã/Đặc biệt 01"` → `phieu-sieu-am-tim_Ma-Dac-biet-01_…`; code `"   "` → `…_khong-ma_…`; a 60-character code is cut to 40.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/unit/test_audio_store.py tests/unit/test_export_filename.py -q` → FAIL (missing method and module).
- [ ] **Step 3: Implement** the model, the migration (plain `op.create_table` plus index on `session_id`), `download` on both stores and `export_filename` (`unicodedata.normalize("NFKD")`, drop combining marks, map `đ/Đ` → `d/D`, regex replace, strip `-`, cut to 40).
- [ ] **Step 4: Run** the unit tests → PASS. With `TEST_DATABASE_URL`, `tests/api/test_health_db.py` still passes (it runs `alembic upgrade head`).
- [ ] **Step 5: Commit** `Add the exports table and storage download links (S4-BE2)`.

---

### Task 2: Finalize service and route

**Files:**
- Create: `backend/app/services/finalize.py`, `backend/app/api/routes/exports.py`
- Modify: `backend/app/api/schemas.py`, `backend/app/main.py` (include router)
- Test: `backend/tests/api/test_finalize.py`

**Interfaces:**
- Consumes: `lock_report(db, session_id, expected_version)`, `retry_expired(row)` (`app/storage/repositories.py`); `_included` logic of `app/services/extraction.py` (move it to a shared helper `included_for_report(db, session_id) -> list[UtteranceRow]` in `repositories.py`, used by both); `render_docx`, `ExportError`; `export_filename`; `AudioStore.put`.
- Produces schemas: `FinalizeRequest(Versioned)` with `blank_fields_acknowledged: bool`; `ExportOut {id: UUID, version: int, created_at: datetime, filename: str}`; `FinalizeResponse {export: ExportOut, report: ReportOut}`.
- Produces: `finalize(db, store, registry, session_id, request) -> tuple[ExportRow, ReportRow]` and route `POST /sessions/{session_id}/finalize` → `FinalizeResponse` (200).

- [ ] **Step 1: Write the failing API tests** in `tests/api/test_finalize.py`, reusing the `case` / `upload` / `extract` / `patch` helpers style of `test_report_edits.py` with `LocalAudioStore(tmp_path)`:
  - `test_finalize_creates_one_export`: after one dictated utterance and `blank_fields_acknowledged=true`, response 200; one `exports` row with `version` = report version and `snapshot` = report state; `exported_version` = version; `version` unchanged; the stored file opens as a zip whose `word/document.xml` contains the dictated EF value.
  - `test_each_precondition_blocks` (parametrized): stale version → `stale_version`; a field with `conflict` → `conflict_unresolved`; an included `pending` utterance → `utterances_not_ready`; an included utterance not yet extracted → `report_out_of_sync`; blanks with `false` → `blank_fields_not_acknowledged`. Each leaves zero export rows and `exported_version` null.
  - `test_no_blanks_needs_no_acknowledgement`: a state with every field set or `not_assessed` finalizes with `false`.
  - `test_utterance_readiness_cases` (Review Focus 3).
  - `test_repeat_finalize_returns_the_same_export` (Review Focus 1).
  - `test_storage_failure_leaves_nothing` (Review Focus 2): a store whose `put` raises → 502 `export_storage_failed`, nothing stored; then a working store → 200.
  - `test_render_failure_is_reported`: monkeypatch `render_docx` to raise `ExportError` → 500 `export_render_failed`, no row.
  - `test_warnings_do_not_block`: EF stored with a `range` warning finalizes.
- [ ] **Step 2: Run** `.venv/Scripts/python -m pytest tests/api/test_finalize.py -q` → FAIL (404 route).
- [ ] **Step 3: Implement** `finalize` inside `with db.begin()`: lock (stale check) → the four state checks in the table order → if `exported_version == version`, return the newest export of that version → insert `ExportRow` with `snapshot = report.state`, flush for its id → `render_docx(ReportState.model_validate(snapshot), registry)` → `store.put(key, data, DOCX_MIME)` → `report.exported_version = report.version`. Map `ExportError` and storage exceptions to the codes above; log `finalize session=… version=… outcome=…`.
- [ ] **Step 4: Run** the file → PASS; then the whole suite.
- [ ] **Step 5: Commit** `Add the finalize endpoint (S4-BE2)`.

---

### Task 3: Download route, session detail and API types

**Files:**
- Modify: `backend/app/api/routes/exports.py`, `backend/app/api/schemas.py`, `backend/app/storage/repositories.py`
- Modify (generated): `frontend/openapi.json`, `frontend/lib/api/schema.d.ts`
- Test: `backend/tests/api/test_finalize.py`, `backend/tests/api/test_sessions.py`

**Interfaces:**
- Produces: `GET /sessions/{session_id}/exports/{export_id}` (200 file locally, 307 to S3; both with `Content-Disposition` and `Cache-Control: private, no-store`).
- Produces: `ReportOut.exported_version: int | None`; `SessionDetail.exports: list[ExportOut]`, newest first.

- [ ] **Step 1: Write the failing tests:**
  - `test_download_returns_the_stored_file`: GET returns the same bytes as stored, `Content-Disposition` names `phieu-sieu-am-tim_…_v<version>.docx`.
  - `test_edit_after_export_keeps_old_export` (Review Focus 4): finalize, patch Section I and EF, check `exported_version < version`, finalize again → two exports; the first download is byte-identical to before and its snapshot still has the old values.
  - `test_export_of_other_session_is_not_found` (Review Focus 5) and unknown id → `export_not_found`.
  - In `test_sessions.py`: a new session has `exports == []` and `exported_version is None`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the route (mirror `play_utterance`: `str` → `RedirectResponse`, `Path` → `FileResponse` with `media_type=DOCX_MIME`, `filename=`) and fill the new schema fields in `report_out` / `load_detail`. Regenerate: `PYTHONPATH=. python scripts/export_openapi.py > ../frontend/openapi.json`, then in `frontend/` `npm run gen:api`. Frontend code is not changed (S4-UI1); `npx tsc --noEmit` and `npm run lint` must still pass.
- [ ] **Step 4: Run** the backend suite, ruff, and in `frontend/` tsc, lint and vitest (PowerShell, `C:\` cwd) → PASS.
- [ ] **Step 5: Commit** `Add export downloads and expose exports on the session (S4-BE2)`.

---

### Task 4: Records

**Files:** `docs/DECISIONS.md` (D83 ASSUMED with the five items), `docs/ARCHITECTURE.md` (`exports` row adds the key format; API table notes the 307 download; `services/finalize.py`, `routes/exports.py`, `export/filename.py` in the layout), `docs/TASKS.md` (S4-BE2 DONE with real counts), `HANDOFF.md`.

- [ ] **Step 1:** Update the four files; quote the real test totals.
- [ ] **Step 2: Commit** `Record D83 and S4-BE2 status`.

## Closing checks
- Backend: `pytest -q` (with `TEST_DATABASE_URL`), `ruff check .`, `ruff format --check .`, `alembic upgrade head` then `alembic downgrade -1` then `upgrade head` on the test database.
- Drift: `git diff --exit-code -- frontend/openapi.json frontend/lib/api/schema.d.ts` after regeneration.
- Not in this task: finalize dialog and exports menu (S4-UI1), Word layout check and the production run (S4-QA1), deleting export objects with a session (S5-BE1).

## Known limits
- If the commit fails after a successful upload, the S3 object stays without a row (orphan, never served). Accepted for the MVP.
- The report row lock is held during render and upload (ARCHITECTURE, concurrency); a slow S3 call delays concurrent edits of the same session only.
