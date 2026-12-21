# S5-QA1 Reopen, re-export and delete on production

**Goal:** Prove on production (`https://ai-ultrasound-frontend.vercel.app`, real Groq, OpenRouter, S3, Neon, Auth0) the S5 acceptance check: a doctor reopens an exported session from the history, edits it, sees "Đã sửa sau khi xuất", finalizes again, can still download the earlier DOCX, and deletes a session so that its rows and its S3 objects are gone.

**Source:** `docs/IMPLEMENTATION_PLAN.md` S5-QA1 ("Reopen an exported session, edit → 'Đã sửa sau khi xuất', finalize again; delete a session"), SPEC §1 step 7 and the session status rule, D83 (exports), D86 (delete, status), D87 (history page), D90 (owner).

**Kind of work:** manual QA in Chrome. No code change is planned; a defect found is recorded, and fixing it is a separate slice with its own plan.

## Ground rules
- Synthetic data only: patient "Bệnh nhân Giả lập S5", code `QA-S5-001`, clips from `fixtures/synthetic/full-01/utterances/` (the first three, as in AUTH0-QA). No real patient data.
- The owner signs in to Auth0 themselves; Claude never types a password.
- Account: `doctor-test-1@ultrasound.test`, so the owner's 13 sessions are not touched.
- Only the new session `QA-S5-001` is edited, finalized and deleted. Older production sessions (QA-S4-001 and the rest) are opened read-only at most. The delete in step 5 is a production delete: Claude asks the owner in chat right before it, naming the session.
- Cost: 3 Groq transcriptions, 1–2 OpenRouter extractions, 3 of the 200 daily uploads.
- Nothing about patients, transcripts or field values goes into logs or committed files beyond what HANDOFF already records for QA sessions (code and checked values).

## Steps

### 1. Prepare an exported session
1. Signed in as `doctor-test-1`: "Phiên mới", Section I with the synthetic patient, synthetic confirmation ticked → workspace.
2. Upload clips 01–03 from the signed-in page (Chrome cannot grant the microphone), wait for ASR "Đã nhận dạng", run extraction ("Thử lại" if needed).
3. "Hoàn tất & tải DOCX": tick the blank-field acknowledgement, confirm. Expect status "Đã xuất", export v*N* in "Các bản đã xuất", download 307 → S3 → 200 with the D83 filename.
4. Record: report version, export id and filename. In the history: status "Đã xuất".

### 2. Reopen from the history
1. Go to "Lịch sử", search `QA-S5`, open the row.
2. Expect the workspace with the same utterances, field values and status "Đã xuất"; audio of one utterance plays (S3 redirect).

### 3. Edit after export
1. Change one dictated field by hand (for example LA) and leave the field.
2. Expect "Đang lưu…" then "Đã lưu", the field source "nhập tay", header status "Đã sửa sau khi xuất".
3. Back in "Lịch sử": the row shows "Đã sửa sau khi xuất".
4. Reload the page: the edit and status persist.

### 4. Finalize again
1. "Hoàn tất & tải DOCX" → confirm. Expect status "Đã xuất" and a new export v*M* (M > N) in "Các bản đã xuất".
2. Download v*M*: the DOCX contains the edited value.
3. Download v*N* from the menu: still works and contains the original value (SPEC: earlier DOCX files remain downloadable).
4. Before step 5, while the presigned URLs are fresh (300 s), note one audio URL and the v*N* and v*M* export URLs returned by the redirects.

### 5. Delete
1. Ask the owner in chat: "Xoá phiên QA-S5-001 trên production?" Continue only on a yes.
2. In "Lịch sử": delete `QA-S5-001` through the dialog. Expect the row gone, search `QA-S5` empty, `GET /api/sessions/{id}` 404 `session_not_found`.
3. Fetch the noted S3 URLs again (still inside their 300 s): expect 404 `NoSuchKey` for the audio and both exports. This shows the objects were deleted without needing AWS credentials. If the URLs expired, record that S3 removal was not observed directly.
4. The history of `doctor-test-1` is empty again. The owner's 13 sessions belong to another account, so this check cannot reach them (D90).

### 6. Record
- `docs/TASKS.md`: S5-QA1 DONE with PASS or FAIL per step. `HANDOFF.md`: an "S5-QA1 result" section (session code, versions, filenames, statuses, what was not covered, findings).
- Commit on a branch `qa/s5-qa1-production`; push and open a PR only with the owner's approval.

## Pass criteria
Every expectation in steps 1–5 holds. A failure is recorded with what was seen; it does not stop the remaining steps unless the session can no longer be used.

## Not covered
- Real microphone recording (Chrome automation cannot grant it).
- A delete that fails at S3 (502 `delete_storage_failed`); covered by backend tests.
- Concurrent edits from two tabs (409 stale version); covered by backend tests.
