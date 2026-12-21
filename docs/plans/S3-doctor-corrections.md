# S3 — Doctor corrections

**Status** · The user confirmed the four MVP behaviors in §2 on 2026-12-20. S3-BE1, S3-BE2, S3-UI1 and S3-UI2 are implemented locally. S3-QA1 awaits production verification after S2. See [test results](../TESTING.md).

**MVP workflow** · One doctor works in one tab. The doctor stops recording, Whisper transcribes the clip, and the LLM fills the report. The doctor can select a field to see its matching transcript and hear the recording, then edit the report directly. The app saves the change automatically. The transcript stays read-only. Multi-tab editing is outside the MVP.

**First acceptance case** · A synthetic recording gives EF 62%. The doctor opens “Nghe lượt #1”, checks the highlighted transcript and changes EF to 60%. Leaving the field saves it once. The report shows “Đã lưu” and “Nhập tay”. After reload the doctor sees 60% and can still consult the original recording and transcript. Editing the value requires no conflict prompt.

## 1. Starting point and parallel work

The planning branch starts at `main` commit `2ef8d42`. It includes per-utterance extraction (D69), playback and section navigation (PR #16), and the [approved S2b plan](S2b-full-form.md). The separate `s2b-full-form` branch through `2a15e0d` contains the 23-field registry, typed model, rebuild, stored rejections and registry-based report rendering. These commits have been merged into this worktree. The first EF case now runs through the local API with synthetic data.

| When | Work that can proceed | Integration boundary |
|---|---|---|
| While S2b continues | Build draft/save logic and an isolated editor against synthetic fixtures and mocked requests. Start with a single numeric field, then cover the remaining controls and inline conflict state. | Use separate modules and tests. Let S2b own the registry, generated types, report rendering, rejection list and rebuild code until integration. |
| After S2b tasks 6–7 | Integrate manual protection, versioned writes and utterance actions with the typed rebuild and stored rejections. | Bring the integrated S2b changes into the S3 branch. Regenerate API types from FastAPI and replace mock-only shapes with generated types. |
| After S2b tasks 8–9 | Connect editors and recording actions to the existing workspace. | Reuse section navigation, field metadata, evidence playback and “Cần xem / Lịch sử”. Run the cross-flow tests below. |
| After the S2 production check and S3 offline checks | Run S3-QA1 on the deployed application with synthetic cases. | Record actual results before closing S3. |

Keep transcripts read-only (D23), exam date fixed, Section VI blank and signatures absent. S4 owns finalization, export and DOCX. S3 supplies the state S4 will check.

## 2. Confirmed MVP behavior

| Action | Expected result from the [decision register](../DECISIONS.md) |
|---|---|
| 1. Clear a value (D76) | Clearing EF saves `value=null`, `source=manual`, `status=unrecorded`. Later rebuilds and reloads keep the blank. The old dictation cannot fill it again. “Không đánh giá” requires an explicit choice. |
| 2. Dictate a different value after editing (D77) | Editing EF from 62% to 60% saves quietly. If a later eligible recording gives 55%, keep 60% and show a small inline warning with the new value and playback. Let the doctor choose. The same rule protects a cleared field. Replaying old evidence or dictating an unrelated field produces no new prompt. |
| 3. Edit in one tab (D78) | One doctor uses one tab. Keep server version checks so a delayed extraction or save cannot overwrite a more recent edit. Multi-tab comparison and reconciliation are outside the MVP. |
| 4. Exclude a recording (D24) | “Loại khỏi báo cáo” rebuilds the report from the remaining included recordings. Keep the excluded audio and transcript available in history. Preserve manual edits and intentional blanks. |

**Integration rules.** D74 in the approved S2b plan supersedes D40 for two dictated values. Apply the latest value and an informational warning. A differing new dictation against a protected manual value creates an inline conflict, which must be resolved before S4 finalization. D69 rebuilds from the currently included successful results. A failed extraction leaves that utterance outside the basis while valid results can still advance the report.

**Recovery.** S3-BE2 allows re-including non-empty transcripts, keeps blank transcripts excluded and preserves exclusion during an ASR retry.

## 3. API and data ownership

Use the existing session routes in [ARCHITECTURE.md §4](../ARCHITECTURE.md). The server owns source, evidence, warnings, conflict candidates, report version and utterance basis. Validate every operation against the session in the path. Return the existing `{code, message_vi}` error format with a session-scoped 404, a stale or ineligible action 409, or a validation 422.

| Operation under `/api/sessions/{id}` | Request | Successful response |
|---|---|---|
| `PATCH /report` | `{expected_version, changes[]}` | Updated `ReportOut` |
| `PATCH /utterances/{uid}` | `{included, expected_version}` | Updated `SessionDetail` including report and rejections |
| `POST /utterances/{uid}/retry` | Retry a failed ASR attempt on this existing recording | Updated `UtteranceOut` with the same ID and sequence |
| `POST /extract` | Existing D69 request after an eligible transcript becomes available | Existing `ExtractResponse` including partial progress |

The inclusion operation checks the version because it changes the report's supporting evidence. Apply the toggle and rebuild from stored results atomically. If an included transcript still needs extraction, the frontend schedules the existing extraction flow once. The server still exposes the gap after a reload. A report edit alone never triggers ASR or extraction.

Example of a single atomic report save using synthetic values

```json
{
  "expected_version": 7,
  "changes": [
    {"op": "patient", "field": "referring_doctor", "value": "Bác sĩ giả lập"},
    {"op": "set", "field": "lvef", "value": 60, "unit": "%"},
    {"op": "note", "field": "lvef_note", "value": "Ghi chú giả lập"}
  ]
}
```

- Cap sizes (review 2026-12-21): a text value, a detail and each list item at 2000 characters, a list at 100 items (`MAX_TEXT`, `MAX_LIST_ITEMS` in `schemas.py`; the editor inputs use the same `maxLength`). Larger values get the generic 422 and persist nothing.
- Accept only a non-empty list of distinct, allowlisted targets. Use explicit `clear`, `not_assessed` and `resolve` operations for clinical fields. A resolution chooses `keep_manual` or `use_dictation` from the locked version. A validated `set` supplies a replacement. Reject stale or missing choices and any client-supplied evidence or metadata.
- Validate Section I using the existing `SectionI` keys. Require name and code. In the same transaction synchronize `SessionRow.patient_name` and `patient_code` with the report so the header, history and reopened form agree. Exclude all patient fields and manual notes from provider calls.
- Use the S2b registry for finite numbers and canonical units, option codes, sets, allowed `detail`, text and ordered conclusions. Require explicit unit confirmation when a unit is missing. Preserve the combined `tricuspid_pulmonary_valve` row. Allow only Section III `<key>_note` text as manual-only notes (D42). Keep notes outside the extraction registry. Support older JSONB reports with missing keys, notes and conflict data.
- Replace `FieldValue.conflict: None` with a nullable list of typed dictated alternatives carrying value, unit, status, detail and exact evidence. Preserve original conversions and warnings for review. A manual field carries `source=manual` and empty evidence. Stored extraction results remain available for playback and rebuild. Guardrail rejections stay in the S2b notice and cannot become resolution choices.

## 4. Implementation checklist

### A. Editable controls and save behavior with mocks — S3-UI1

**Files** · `frontend/components/report-form/field-editor.tsx`, `frontend/lib/session/use-report-edits.ts`, `frontend/tests/field-editor.test.tsx`, `frontend/tests/use-dictation-flow.test.tsx` (new). Reuse existing shadcn/ui controls and the new-session validation rules.

- [x] Cover one number, one option and a delayed response in tests. Keep drafts keyed by session and field, separate from the last acknowledged report. Only clear a draft when its own submitted revision succeeds.
- [x] Keep the compact report layout. Edit in place, keeping “Nghe lượt #…” reachable. Give every control a Vietnamese label. Handle Section I, fixed-unit numbers with decimal comma or point, enum, checkbox set, detail, notes, long text and ordered conclusion lines. Preserve unrecorded and explicitly unassessed states.
- [x] Save a changed text or numeric input on blur or Enter. Ignore Enter during IME composition and suppress duplicate blur saves. Commit select and checkbox changes immediately (D48). Send the whole typed field including detail so one control cannot erase its sibling. Let Space operate the focused control without starting the microphone.
- [x] Serialize report writes per session using the last acknowledged version. Keep “Đang lưu…” visible while writes are pending. Show “Đã lưu” only after acknowledgement. Keep failed input visible with “Chưa lưu” and “Thử lại”. Separate these states from the extraction banner.

**Acceptance** · An unchanged blur sends zero requests. Enter followed by blur sends one. Two fast commits use successive versions. A late response cannot replace a newer draft. Switching sessions drops stale responses and keeps each session's values isolated.

### B. Save a correction atomically — S3-BE1

**Files under `backend/`** · `app/api/{schemas.py,routes/reports.py}`, `app/main.py`, `app/services/report_edits.py`, `app/domain/report.py`, `app/storage/repositories.py`. Test in `tests/api/test_report_edits.py`.

- [x] At S2b integration, align the older D40 references in SPEC F11 and SAFETY §2 with D74 and D77. Remove D24 from the list of assumptions in SPEC and update the S3-BE1 verification in IMPLEMENTATION_PLAN to check the current included results under D69.
- [x] Lock the report row in a short transaction, check `expected_version` and validate all changes before writing. Roll back the batch on any error. Increment the version once for a real state change. Preserve `utterance_basis`, exam date and export metadata on manual-only saves.
- [x] Apply the source and blank rules above. Recompute applicable S2b warnings, including range and FS mismatch, without deriving measurements. A manual confirmation of an uncertain value is an explicit edit even if the number stays the same.
- [x] Wire the route, regenerate OpenAPI and TypeScript types, and add `patchReport` to `frontend/lib/api/client.ts`. Reuse the API error envelope. Check that validation errors and logs contain no field values.

**Acceptance** · Clear EF 62%, save, dictate a different field and reload. Verify EF remains blank and manual with no conflict from the old quote. Also test a successful mixed batch and reload, invalid last change with zero persisted edits, a stale save after extraction advances the version, invalid types and units, a legacy three-field session, and matching Section I values in detail and history.

### C. Rebuild and resolve conflicts — S3-BE1 and S3-UI2

**Files** · `backend/app/domain/{merge,report}.py`, `backend/app/services/{extraction,report_edits}.py`, `frontend/components/report-form/{report-panel,field-conflict}.tsx`. Extend rebuild, extraction, report-edit and report-panel tests.

- [x] Compute the effective dictated result using S2b's existing per-type aggregation. Compare normalized values, status, units and detail. Compare sets without order and conclusions in order. Respect D74 for dictation-only changes. Keep the protected manual or default value visible when a differing suggestion needs review.
- [x] To prevent recurring conflicts, persist the supporting utterance IDs already reviewed for each protected field in report JSONB, defaulting to an empty list for older reports. Derive them on the server from eligible stored results at edit or resolution time. Compare the current effective suggestion against that reviewed evidence. Remove conflicts when the suggestion matches or loses its support. Test re-inclusion of a previously reviewed utterance and a genuinely new differing utterance.
- [x] After provider calls, lock and reload the latest report and current inclusion flags. Store results for excluded rows but omit them from the rebuild. A late provider failure must never replace a successfully stored result from another request. Keep provider calls outside database transactions.
- [x] Show “Giá trị nhập tay” alongside “Giá trị từ lời đọc”, units, detail and playback. Offer “Giữ giá trị nhập tay”, “Dùng giá trị từ lời đọc” and inline replacement. Require explicit completion of missing units or ambiguous choices. Store the resolution as manual and clear the conflict only on acknowledgement.

**Acceptance** · After the doctor saves EF 60%, a later recording gives EF 55%. Keep 60% and show the new suggestion with playback. Resolve it, reload and rebuild. An unrelated recording must leave that choice settled. Also pause a mock extractor, save a correction, then release the extractor. Verify the correction survives. Repeat with extraction finishing first and require a 409 for the stale edit. Two differing dictations before a manual edit produce only the D74 warning.

### D. Change recording inclusion and recover failures — S3-BE2 and S3-UI2

**Files** · `backend/app/api/routes/utterances.py`, `backend/app/storage/audio_store.py`, `backend/app/services/extraction.py`, `frontend/components/utterances/utterance-list.tsx`, `frontend/lib/session/use-dictation-flow.ts`, `frontend/lib/api/client.ts`. Extend the corresponding API, audio-store and UI tests.

- [x] Set the requested inclusion flag idempotently. Preserve the audio, transcript and stored result. Use the same lock order and rebuild path as extraction. Recompute evidence, warnings, conflicts, rejections, basis and version together. Excluding the sole source clears a dictated field. Earlier eligible evidence can resurface. Manual values and notes survive.
- [x] Show “Loại khỏi báo cáo” or “Đưa lại vào báo cáo” on the relevant history row. Keep exclusion visible with the transcript collapsed. Preserve playback and scroll position. Refresh “Cần xem / Lịch sử” from current rejections.
- [x] Distinguish retry paths. A failed upload retries the queued blob with the same sequence. Failed ASR retries stored audio through `ASRProvider`. A missing recording asks the doctor to record again. Failed extraction retries through `POST /extract` and retains successful progress.
- [x] Add bounded server-side audio reads to `AudioStore` for local files and private S3. Share the existing ASR result and silence handling with upload. Claim a retry atomically, release the connection before storage and ASR work, and guard completion with an attempt ID. Persist a bounded retry lease in `asr_meta` so an interrupted retry can recover and a late attempt cannot overwrite a newer result. Preserve a concurrent exclusion. Only schedule extraction for an included, non-blank successful transcript.

**Acceptance** · Test cross-session IDs, repeated toggles, exclusion during extraction, re-inclusion with zero extra LLM calls for stored results, two simultaneous ASR retries, failure then success, expired attempt, silent result and missing audio. Verify one utterance ID and sequence throughout.

### E. Connect the session and handle stale versions — S3-UI1 and S3-UI2

**Files** · `frontend/components/session/workspace.tsx`, `frontend/components/report-form/report-panel.tsx`, `frontend/lib/session/{use-dictation-flow,use-report-edits}.ts`, `frontend/tests/{workspace,use-dictation-flow,use-report-edits}.test.tsx`.

- [x] Use one acknowledged report per session. A delayed extraction in the same tab can finish while the doctor edits. Ignore older responses and keep the active draft and queued uploads intact.
- [x] On a stale save (409), retain the draft, refresh the report and show “Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.” Require a fresh user action before retrying the change. If a response is lost, fetch the saved state before retrying. Keep “Chưa lưu” visible until the server confirms the edit.
- [x] Derive incomplete coverage from both directions of the basis comparison plus pending and failed included rows. Keep “Báo cáo chưa cập nhật lượt nói mới nhất” and “Thử lại” for extraction failures. Manual editing stays available. Expose unsaved, stale and unresolved states for S4.

**Acceptance** · In one tab, exercise failed saves, a response lost after commit, out-of-order extraction responses, a second edit during a save and navigation between sessions. Verify that an old response cannot reset the header, evidence or active draft.

### F. Verification and handoff — S3-QA1

Run focused tests for each task, then the full suites. Use a dedicated disposable PostgreSQL test database because the repository's fixtures truncate tables. Default checks use synthetic data and mock providers.

| Directory | Commands |
|---|---|
| `backend/` | `.venv/Scripts/python -m pytest -q`, `.venv/Scripts/python -m ruff check .`, `.venv/Scripts/python -m ruff format --check .` |
| `frontend/` | `npm.cmd run gen:api` after exporting the updated OpenAPI schema, `npm.cmd test -- --configLoader runner`, `npm.cmd run lint`, `npm.cmd run build` |

- [x] Verify generated OpenAPI and field registry drift tests. Run Chrome and Edge at 1024 and 1280 px with synthetic fixtures. Check keyboard navigation, Space while editing, playback, autosave feedback and forced provider failures.
- [ ] On production, use a synthetic session to exercise the EF example, change Section I and a note, exclude and restore the sole evidence for another field, then reopen. Record expected versus actual behavior and counts. Keep provider failure injection in local mock tests.
- [x] Update [TASKS.md](../TASKS.md), [HANDOFF.md](../../HANDOFF.md), [TESTING.md](../TESTING.md) and the approved decision entries. Report failed or unverified checks separately. Mark S3 complete only after S3-QA1 passes.

**Rollout** · Existing JSONB holds optional notes, reviewed evidence and retry metadata. A legacy three-field report passed the API test. Deploy the S3 reader first because older readers reject non-null conflicts. Avoid a rollback to S2 readers once S3 writes are enabled. No new dependency was added. Keep the reference template untouched and keep logs limited to IDs, counts, timings and error codes.
