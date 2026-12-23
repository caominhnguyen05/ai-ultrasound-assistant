# Decision register

Single source of truth for project decisions. Rewritten 2026-12-18 after the requirements review; earlier drafts are obsolete.

Status: **CONFIRMED** (decided by the user) · **ASSUMED** (assistant default applied because the user accepted proposals for unanswered items; may be changed by the user) · **PENDING** (open) · **DEFERRED** (explicitly after MVP).

Rules for agents: never change PENDING/ASSUMED to CONFIRMED without explicit user approval in conversation. Add rows rather than silently rewriting; note the date when a status changes.

## Scope and audience
| ID | Status | Decision |
|---|---|---|
| D01 | CONFIRMED | MVP: Vietnamese cardiac (transthoracic) ultrasound reporting assistant using one reference form (`docs/templates/ultrasound_report_template.docx`). Synthetic data only. |
| D02 | CONFIRMED | Reference form is not an official Vinmec form; its terminology is the hospital's standard terminology. |
| D03 | CONFIRMED | Solo developer. Audience: physicians and the project proposer. UI must be polished and easy to use. Vietnamese UI. |
| D04 | CONFIRMED | Budget and project-management/cost tasks are out of scope for docs and plan. |
| D05 | ASSUMED | Timeline about 7–8 working days solo (user's original target was 3–5 days). |
| D06 | CONFIRMED | Supported clients: desktop Chrome and Edge. |
| D07 | CONFIRMED | No autonomous agent, multi-agent, RAG, training, image analysis, HIS/RIS/EMR integration in MVP. |

## Stack and infrastructure
| ID | Status | Decision |
|---|---|---|
| D10 | CONFIRMED | Frontend: Next.js (App Router) + TypeScript, deployed on Vercel. |
| D11 | CONFIRMED | Backend: Python FastAPI. |
| D12 | CONFIRMED | Database: PostgreSQL. |
| D13 | CONFIRMED (2026-12-18) | Hosting: backend packaged as a Docker image and run as a Render web service (Singapore region, defined in `render.yaml`); PostgreSQL on Neon (Singapore); frontend on Vercel. Render free tier during development (sleeps when idle, slow first request); an always-on paid instance is recommended for live demos — user decides before demos. Replaces the earlier Vercel-Python assumption. |
| D14 | CONFIRMED | Audio storage: AWS S3. Bucket region `ap-southeast-2` (Sydney), because the AWS account is restricted to Sydney (2026-12-19); private, SSE-S3, IAM user limited to the bucket. |
| D15 | CONFIRMED | ASR: Groq `whisper-large-v3` (request/response API, no streaming). `MockASR` always available for tests. |
| D16 | CONFIRMED | LLM: cloud via OpenRouter (mandatory). Model set by environment variable; default a current Claude Sonnet or GPT model with structured output. Prefer zero-data-retention providers. `MockExtractor` for tests. S0 spike (2026-12-19): ZDR routing (`provider.zdr=true`) accepted with `openai/gpt-4.1-mini`, strict JSON schema works. |
| D17 | SUPERSEDED | Public demo link without authentication, shared only with invited testers. The user accepted the risks of shared history and possible misuse. The new-session form requires synthetic-data confirmation. The user requested removal of the persistent banner after S1. | **Superseded by D88 (2026-12-21): the app now requires an Auth0 login.**
| D18 | ASSUMED | Cost guard without auth: provider spending limits (Groq, OpenRouter) plus a configurable daily utterance cap enforced in the database. |

## Capture and processing
| ID | Status | Decision |
|---|---|---|
| D20 | CONFIRMED | Push-to-talk: Space key or button toggles recording; one press = one utterance. Continuous VAD is DEFERRED. |
| D21 | CONFIRMED | Two-step processing per utterance: upload → ASR → transcript shown immediately; then LLM extraction over the full session transcript → report updated. |
| D22 | CONFIRMED | Free-form dictation; doctors are assumed to say abbreviations as written (LVIDd, LVIDs, EF/LVEF, FS, LA, Ao, RV, PASP). |
| D23 | CONFIRMED | Transcript is not editable by the doctor. Corrections are made by editing the report manually. |
| D24 | CONFIRMED | The doctor can select “Loại khỏi báo cáo”. Rebuild the report from the remaining included utterances and retain the excluded recording and transcript in history. |
| D25 | ASSUMED | Maximum utterance length 60 s (auto-stop); no limit on utterances per session apart from the daily cap. |
| D26 | CONFIRMED | Audio persisted for playback; session history keeps audio, transcripts, the current report and all exports. |
| D27 | DEFERRED | Voice correction commands; chunked live transcript preview; VAD. |
| D65 | CONFIRMED | 2026-12-19. The dictation panel uses a round microphone button, a live waveform with a time scale, elapsed time and a stop button. Omit the ready and recording labels. Each transcript has its own disclosure arrow. |
| D66 | CONFIRMED | 2026-12-19. Supersedes the waveform and time scale in D65. Use ElevenLabs UI LiveWaveform with its default presentation and the recorder's existing microphone stream. Remove the custom time ruler and keep the elapsed timer. |
| D67 | CONFIRMED | 2026-12-19. Restore the eight-second time ruler and red playhead from bd176b7. Keep the default ElevenLabs UI LiveWaveform from D66. The ruler tracks elapsed recording time independently of the live signal. |

## Extraction rules
| ID | Status | Decision |
|---|---|---|
| D30 | CONFIRMED | The system records only what the doctor says. No inferred, derived or default clinical values (except D35). |
| D31 | CONFIRMED | Unit conversion only when the unit is spoken; keep the original value and unit. Missing unit → `uncertain`. (Revised by D79 for single-unit fields.) |
| D32 | CONFIRMED | (Superseded by D72.) Group statements (e.g. "các van bình thường") apply only to valves in the configured alias list; each field keeps its own evidence. |
| D33 | CONFIRMED | No derived fields. If dictated FS differs from FS computed from LVIDd/LVIDs, show an informational warning only. |
| D34 | CONFIRMED | Plausibility ranges in a config file produce warnings only; any value the doctor says can be recorded. |
| D35 | CONFIRMED | Section II method "Siêu âm tim qua thành ngực" pre-ticked with a visible "mặc định" badge; image quality, modalities and heart rate only from dictation or manual entry. |
| D36 | ASSUMED | Valve severity recorded verbatim in "Mức độ/nhận xét"; only the regurgitation/stenosis/normal/abnormal checkbox is structured. A valve may have both regurgitation and stenosis. |
| D37 | CONFIRMED | "Không tràn dịch" is recorded as "Có: không tràn dịch" text; it does not tick "Không ghi nhận bất thường". Not enforced by code (D72). |
| D38 | CONFIRMED | Conclusions verbatim after ASR with sentence-initial capitalization only; "kết luận" keyword switches to conclusions. (Revised by D81: the LLM decides from meaning, also when the keyword is misheard.) |
| D39 | ASSUMED | More than three conclusions allowed; the export adds lines after line 3. |
| D40 | ASSUMED | Same field dictated with different values → latest value shown, field flagged `conflict` with all evidence; doctor must resolve before finalize. (Revised by D74.) |
| D41 | ASSUMED | `not_assessed` only when the doctor explicitly says a structure was not assessed. **Superseded 2026-12-20 (user decision):** dictation never produces `not_assessed`; the LLM returns only what the doctor said and "không đánh giá" leaves the field unrecorded. The doctor can choose "Không đánh giá" manually (S3). |
| D42 | CONFIRMED | Notes/reference column left empty; manual entry allowed. |

## Extraction safety and consistency (2026-12-18, after external review)
| ID | Status | Decision |
|---|---|---|
| D43 | CONFIRMED | Guardrail policy: candidates failing evidence checks (wrong field binding, negation inversion, quote not found, non-verbatim text) are rejected individually and shown to the doctor in a rejected-values notice; never applied silently. Unverifiable bindings are applied as `uncertain`. The whole run fails (report unchanged) only for schema-invalid output or provider errors. |
| D44 | CONFIRMED (revised by D69) | Value retention: a dictated value not re-confirmed by a later run is kept with warning `not_reconfirmed` while any of its evidence utterances is still included; it resets to `unrecorded` only when all its evidence utterances are excluded. |
| D45 | CONFIRMED | The report records its `utterance_basis` (included utterances used). Finalize requires basis = current included set and no pending/failed included utterance. If extraction fails, the doctor retries or excludes the unreflected utterances and enters values manually. |
| D46 | CONFIRMED (revised by D69) | No DB lock during provider calls: snapshot → LLM outside transaction → short locked transaction that discards the run if the utterance set changed, otherwise merges against the latest state. |

## Finalize, storage and export
| ID | Status | Decision |
|---|---|---|
| D47 | CONFIRMED | No separate approval step and no save button: one action "Hoàn tất & tải DOCX" opens a dialog (blockers, warnings, blank fields) and, on confirmation, exports the exact current version. This confirmation is the doctor's explicit review. No separate review screen. |
| D48 | CONFIRMED | Autosave: text inputs save on blur or Enter when changed; selects/checkboxes save immediately. |
| D49 | CONFIRMED | Report stored as one row per session, overwritten with an integer `version`; each export stores a full snapshot; each LLM call is recorded in `extraction_runs`. No full revision history in MVP. |
| D50 | CONFIRMED | No hard required fields. The finalize dialog lists all `unrecorded` fields; one explicit acknowledgement "xác nhận để trống". Unresolved conflicts block finalize. |
| D51 | CONFIRMED (revised by D47) | A finalized session can be reopened and edited; status becomes "Đã sửa sau khi xuất" until finalized again. |
| D52 | CONFIRMED | Approver/signature names left blank in MVP; no login, no signature. |
| D53 | CONFIRMED | Export DOCX only (no PDF), filling the reference form in place: layout and all form text unchanged, including the "reference form / not official Vinmec" header and footer. |
| D54 | CONFIRMED | Export rendering: `unrecorded` → "……" (form placeholder kept), `not_assessed` → "Không đánh giá". |
| D55 | CONFIRMED | Facility name, address and report ID left blank. Examination date = session creation date (dd/mm/yyyy). |
| D56 | CONFIRMED (revised by D47) | A DOCX is only created by the finalize action from the current version after its checks pass; drafts are viewed on screen. |
| D57 | CONFIRMED | Patient info entered manually at session creation; name and patient ID required, other fields optional. |
| D58 | CONFIRMED | "Xoá phiên" deletes the session's audio (S3), transcripts, report, extraction runs and exports. |
| D59 | CONFIRMED | All earlier exports stay downloadable as stored; exports older than the current version are labelled "Bản cũ". |

## ASR configuration (2026-12-19, from S1-QA1)
| ID | Status | Decision |
|---|---|---|
| D62 | ASSUMED | Groq Whisper is called with no `prompt` (empty `whisper_prompt.txt`). Evidence on 5 synthetic clips: the glossary prompt echoed itself; a sentence prompt turned "46.5" into "6.5" (wrong value that passes guardrails); no prompt keeps all numbers correct but may mishear "EF" as "Ế" (value missed, safe failure). Re-evaluate in S2-AI4 on the full fixture set. |

## Guardrail matching and stale values (2026-12-19, from the browser check)
| ID | Status | Decision |
|---|---|---|
| D63 | ASSUMED | Guardrail alias matching ignores a hyphen inside a field name (`LVID-D`, `LV-IDD`) and accepts digits directly after the name (`LVIDD48`); the name must not touch a letter on either side (`EFX62`, `SEF 62` stay rejected). Spaces inside names are not ignored. Misheard names (`LVIDX`, `AF`) stay rejected. (Revised by D73: a number with no recognised field name before it is applied as `uncertain`, not rejected.) |
| D64 | ASSUMED | Field warning `newer_value_rejected`: when the winning accepted value comes from utterance seq s and an utterance with seq > s has a rejected candidate for the same field, the field keeps its value and gets this warning (UI: "Cần kiểm tra"). Recomputed on every applied run. Extended 2026-12-20 (user decision): a rejected candidate in the **same** utterance as the winning value also sets the warning, so a row whose other statement was rejected is not shown without a warning. |

## Report workspace and evidence playback (2026-12-20)
| ID | Status | Decision |
|---|---|---|
| D68 | ASSUMED | The read-only workspace gives the report three-fifths of the two-panel layout from 1024 px up. All six section links are visible. Clinical fields use the current report state, with compact measurement rows and full-width narrative fields. Selecting evidence opens the recording, highlights the matching transcript span, and plays one clip at a time. The audio route streams local files and redirects to a five-minute presigned URL for S3. |

## Per-utterance extraction (2026-12-20, S2a)
| ID | Status | Decision |
|---|---|---|
| D69 | CONFIRMED | Per-utterance extraction (user approved 2026-12-20). Each included utterance is sent to the LLM alone, once, when it is new (or after a failure). Its guardrail-checked result is stored on the utterance (`extract_status`, `extract_result`). The report is rebuilt from the stored results of all included utterances: per field the highest seq wins; within one utterance the value whose quote comes later wins. Manual and default fields are untouched; a dictated field with no supporting result returns to `unrecorded`. A run is no longer discarded when the utterance set changes (revises D46; the LLM call still holds no DB connection). `not_reconfirmed` (D44) is no longer produced, because stored results persist until their utterance is excluded. |

## Full form extraction (2026-12-20, S2b)
| ID | Status | Decision |
|---|---|---|
| D72 | CONFIRMED | The form sent to the LLM mirrors the template rows, and the LLM decides which row a statement belongs to (user decision 2026-12-20). No structure keywords, negation tokens, not-assessed phrases or valve group aliases are configured; guardrails check evidence only (quote, numbers, units, valid options, verbatim text). "Van ba lá / van ĐMP" is one field, `tricuspid_pulmonary_valve`. Supersedes D32; D37 and D41 are no longer enforced by code (the doctor reviews). |
| D73 | CONFIRMED | Numeric binding and units (user approved 2026-12-20). A number whose nearest preceding field name belongs to another field is rejected (`binding`). A number with no field name before it, or after several names listed together ("LVIDd và LVIDs lần lượt 48 và 32"), is applied as `uncertain` with warning `binding_unverified`. A missing unit is applied as `uncertain` with warning `unit_missing` (D31). Each numeric field's form label also counts as its name. Consequence: a misheard name ("Chỉ số Ế là 55%") may fill EF as "Cần xác nhận". |
| D74 | CONFIRMED | Revises D40 (user approved 2026-12-20). Two dictated values for one field are not a conflict: the latest wins (D69) and the field gets the info warning `earlier_value_differs` ("Lượt trước có giá trị khác"); it does not block finalize. Manual-vs-dictation conflicts are decided in S3. |
| D75 | ASSUMED | Value rules per type: number, enum, set and text fields keep the latest value. Within one utterance, set candidates for one field are united; enum candidates that disagree give the later option with status `uncertain` and both details. Conclusions accumulate across included utterances in order, without duplicates. `original` is kept only when a unit was converted. Results stored by S2a are read as they are and not re-extracted. Plausibility ranges and the FS tolerance (5 percentage points) in `fields.yaml` are PROPOSED values (D70). |
| D79 | ASSUMED | Revises D31 (user approved 2026-12-21). The LLM returns `unit` as one of the field's catalogue units even when Whisper spells it differently ("96 lần 1 phút" → `lần/phút`). For a field with a single unit and no conversion (heart rate, EF, FS, PASP, velocity), that unit is trusted: no `unit_missing` when the transcript's unit token is not recognised. A field with a cm/mm conversion still needs the unit heard in the transcript, otherwise `uncertain` + `unit_missing` and no conversion. A null unit from the LLM still gives `unit_missing`. Number in the quote, unit belonging to the field and binding checks are unchanged. (D76–D78 are taken by the S3 branch.) |
| D80 | ASSUMED | Interim default LLM `openai/gpt-5.4-mini` (user approved 2026-12-21), replacing `openai/gpt-4.1-mini`, until S6-AI1 settled D71 (confirmed 2026-12-22). Compared on the real-provider tests: gpt-4.1-mini found 1 of 4 conclusions after a misheard "Cách luận"; gpt-4.1 found all but also put non-conclusion statements into conclusions; gpt-5.4-mini found exactly the 4 conclusions, kept all FULL-01..03 numbers and options right, gave shorter quotes, about 1.8–2.1 s per utterance. Price per 1M tokens in/out: 4.1-mini $0.40/$1.60, 5.4-mini $0.75/$4.50, 4.1 $2/$8. ZDR routing and strict JSON schema work. Set by `OPENROUTER_MODEL` (config default, `render.yaml`). |
| D81 | ASSUMED | Prompt rules (user approved 2026-12-21). Conclusions: if the doctor states a conclusion, the LLM fills conclusions, deciding from meaning even when "kết luận" is misheard ("cách luận"); one item per finding, verbatim, also when the finding fills another field. A structure the doctor says was not examined ("không đánh giá", "không khảo sát") gets no candidate: never "Có" or "Không ghi nhận bất thường" with those words as detail. Revises D38. |

## Repository and documentation
| ID | Status | Decision |
|---|---|---|
| D60 | CONFIRMED | Project has its own git repository. |
| D61 | CONFIRMED | `AGENTS.md` is the single source of agent instructions; `CLAUDE.md` imports it; details in `docs/`; `backend/AGENTS.md` and `frontend/AGENTS.md` are filled when code exists. No `GEMINI.md` or `.github/*`. |

## Doctor corrections (2026-12-20, S3)

| ID | Status | Decision |
|---|---|---|
| D76 | CONFIRMED | A clinical field the doctor clears stays blank across rebuilds. Earlier dictation cannot fill it again. |
| D77 | CONFIRMED | A manual correction saves without a conflict prompt. A later differing dictation keeps the doctor's value and shows a small inline warning so the doctor can decide. |
| D78 | CONFIRMED | The MVP assumes one doctor in one tab. Keep backend version checks to protect edits from late results. Multi-tab editing is outside the MVP. |

## DOCX rendering (S4-BE1)

| ID | Status | Decision |
|---|---|---|
| D82 | ASSUMED | Print stored measurements with a decimal point and up to six fractional digits. Print uncertain values like recorded values. For `not_assessed`, print “Không đánh giá” in numeric/text cells or after the unticked options in choice cells. Print a stored Section III note (D42) in the note/reference column, else keep its dots. Keep facility, address, report ID and signature names as the original blanks. Format ISO birth dates as `dd/mm/yyyy` and keep other birth date strings as entered. Treat whitespace-only text as blank and print available details even when no option is ticked. Keep three conclusion slots and add lines for further conclusions. Fill recommendations in the supplied form. |
| D83 | ASSUMED | Finalize and exports (user approved 2026-12-21). Filename `phieu-sieu-am-tim_<patient_code>_<yyyymmdd>_v<version>.docx`: the code from the snapshot without accents, runs outside `A-Za-z0-9-` become `-`, at most 40 characters, `khong-ma` if empty; the code appears only in the filename, never in storage keys or logs. Download: `GET /exports/{eid}` redirects to a 300 s presigned S3 URL with `Content-Disposition: attachment` (local storage streams the file). Finalizing a version that is already exported returns its export and creates nothing; the SPEC §6 checks still run first, so a repeat request fails closed if, for example, a new utterance is still processing. Out-of-range numbers do not block (F10). Error codes `conflict_unresolved`, `utterances_not_ready`, `report_out_of_sync` (409), `blank_fields_not_acknowledged` (422), `export_render_failed` (500), `export_storage_failed` (502), `export_not_found` (404). |
| D84 | ASSUMED | Finalize UI (user approved 2026-12-21). Header: name, code, exam date and status badge (Nháp / Đã xuất / Đã sửa sau khi xuất) on the left; "Các bản đã xuất" (hidden while there is no export) and "Hoàn tất & tải DOCX" on the right; the save indicator stays in the report card. The primary button is always enabled and the dialog lists why finalizing is blocked (conflicts, stale version, processing or failed utterances, a save in progress, unsaved or failed edits with links to the fields); its confirm button stays disabled while a blocker exists or blank fields are unacknowledged. Blank fields are listed by section; each entry and each conflict links to the field (closes the dialog, scrolls, focuses). Out-of-range values, uncertain values and values whose newer dictation was rejected (D64) are shown as non-blocking warnings. A 409 also clears the blank acknowledgement. Export times show as `dd/mm/yyyy HH:mm` in UTC+7 with `v<version>`; exports of older versions are labelled "Bản cũ". After success the dialog closes and the download starts; a 409 refreshes the session and shows the server message. |
| D85 | ASSUMED | Page frame and app header (user approved 2026-12-21). The header and every page share one `PageContainer`: full width with 16/24/32 px side padding at <640/640–1024/≥1024 px, capped at 1280 px and centred above, so left edges line up at every width. Narrow content (the new-session form) keeps a max width but aligns to the frame's left edge. Header: a brand mark (white icon on `teal-700`, chosen over cyan-700, blue-600 and sky-700) and title linking home, an outline "Dữ liệu giả lập" badge (from 640 px) and a "Phiên mới" button (icon only below 420 px, hidden on `/sessions/new`). The header is sticky (solid background, `z-30`, height `--app-header-h`). The report tab bar and the recorder panel sit below it, and the scroll offset for section and field jumps adds the header height. History navigation stays in S5-UI1. |
| D86 | ASSUMED | History API and daily cap (user approved 2026-12-21). `GET /api/sessions?q=&limit=` returns `status` (`draft`/`exported`/`edited_after_export`), `utterance_count` (all utterances, including excluded ones), `updated_at` (the report's) and stays newest session first; `q` is a substring match on patient name or code ignoring case and Vietnamese accents (`đ` = `d`), on the stored `sessions.search_key`, with `%` and `_` literal. The original list response and limit rules are superseded by paged responses in D87. `DELETE /api/sessions/{id}` (204) locks the report, deletes every audio and export object first, then the session row (cascade); a failed object delete returns 502 `delete_storage_failed` and removes no row, so it can be retried; allowed in every status; hard delete. Daily cap: `DAILY_UTTERANCE_CAP` (default 200; empty means the default), one cap for the deployment, per Vietnam day, counted in `usage_counters` by an atomic upsert in the transaction of the accepted upload (supported type, not empty, not too large, new `seq`); over the cap returns 429 `daily_cap_reached` with no object, no row and no ASR call. Repeat uploads of an existing `seq`, ASR retries and extraction do not count; deleting a session does not refund. |
| D87 | ASSUMED | Session history and pagination (user approved 2026-12-21). ~~The home route redirects to `/sessions`~~ (replaced by D103), which has the primary “Phiên mới” action. The header links to history and hides its new-session action on history and the new-session form. Search by name/code waits 300 ms and resets to page 1. `GET /api/sessions?q=&page=&limit=` returns `{items, total, page, limit}` with a filtered total, `page >= 1`, `limit` 1–100 (default 20), and newest first by `created_at DESC, id DESC`. Out-of-range pages have empty items. History dates use Vietnam time. Deletion requires confirmation, treats 404 as success, refreshes the current page and moves back if that page is empty. Other delete errors keep the dialog open. Uploads with HTTP 4xx stop automatic retry and show the server message. |
| D91 | CONFIRMED | Visual refresh (user approved 2026-12-22; plan `docs/plans/S6-UI1-visual-refresh.md`). Filled black buttons become one shared blue primary button (`#1b3fae`), including the microphone and "Dừng ghi âm". The logo is a scan-sector outline with an ECG trace (replaces the D85 brand mark); the font stayed Inter (replaced by D92). The recordings list uses compact cards on a grey-blue panel with "Lượt #n" and "Nghe lại"; no "Mới nhất" or "Đã nhận dạng"; transcripts open by default. The history page has a blue "Phiên mới", a bordered search box and a new table (replaces the D87 table layout). Pages stay white. The report UI is unchanged; the paper-form report is undecided. ASSUMED within it: only filled buttons change; no line joining report and recordings; table accent is the same blue; "Mở" removed (the name is the link); status pill colours also show in the exam header; the tab icon uses the new logo; a collapsed recording shows its title only (except failed or excluded ones). |
| D92 | CONFIRMED | App font is Be Vietnam Pro, weights 400 to 700, replacing Inter (user chose it 2026-12-22 after comparing both in the running app). |
| D93 | CONFIRMED | The server status badge on the history page is hidden when server and database work; the waiting and failure messages stay (user, 2026-12-22). |
| D94 | CONFIRMED | The header no longer shows the "Dữ liệu giả lập" label (user, 2026-12-22; changes D85). The synthetic-data confirmation when creating a session stays (`docs/SAFETY.md`). |
| D95 | CONFIRMED | The session patient bar (name, code, date, status, exports, "Hoàn tất & tải DOCX") stays pinned under the app header. At the top of the page it looks as before; once scrolled it becomes a rounded box with a very light grey background (user, 2026-12-22). |
| D96 | CONFIRMED | Left panel of the session page (user chose option B, 2026-12-22; replaces the grey-blue panel and large microphone of D91). White panel with very light grey recording cards; the playing recording has a blue outline. The microphone is 56 px with its hint beside it; the title, timer and waveform show only while recording. The recorder stays in place and only the recordings list scrolls. |
| D97 | CONFIRMED | A field opened from the finalize dialog gets a light blue background with a blue line on its left until focus leaves it; clicking a report row shows nothing (user, 2026-12-22). Report layout is unchanged. |
| D98 | CONFIRMED | Finalize dialog restyled for readability (user asked, 2026-12-22): wider, divided header, blank fields grouped by report section in one bordered list with a count per section and field chips, and the acknowledgement in its own band. Added hint "Chọn một mục để đến vị trí đó trong báo cáo." Behaviour is unchanged. |
| D99 | CONFIRMED | The recorder is a soft blue area with a "Bắt đầu ghi âm" title, a 64 px ringed microphone and the hint "hoặc nhấn Space", so it reads as the first action (user chose option A, 2026-12-22; adjusts D96). |
| D100 | CONFIRMED | No paper-form style report view in the MVP (user, 2026-12-22). The report UI stays as it is; this closes the question left open in the S6-UI1 plan. |
| D101 | CONFIRMED | Account menu (user approved 2026-12-22): the header shows the name (one line, cut at 180 px, full on hover; hidden on narrow screens) beside the initial avatar; a 320 px box shows avatar, name and email, "Cài đặt tài khoản" (placeholder, kept enabled) and "Đăng xuất". Without a real name the header uses the part before "@" and the box shows the email once. |
| D71 | CONFIRMED | Default OpenRouter model is `openai/gpt-5.4-mini` (user, 2026-12-22, after `docs/eval/2026-12-22-s6.md`). No other model was compared in that run; the earlier comparison is in D80. |
| D102 | CONFIRMED | For the MVP the wrong `lvef` on full-02 ("FS 18%" transcribed as "EF 18%", so the report says 18 instead of 28) is accepted as a known limitation and does not block the demo (user, 2026-12-22). The release gate of TESTING.md §6 otherwise stands. |
| D103 | CONFIRMED | Public landing page at `/` (user, 2026-12-22, after three mockups in `docs/design/landing-proposals/`; changes the home redirect of D87 and the logged-out rules of D89). Mockup B with parts of mockup A: hero with four photos that change every 3 seconds and a raised thumbnail; mockup B's four-step walk (pinned, moves sideways while scrolling; swiped on narrow screens), then the "Từ đầu dò đến phiếu kết quả" gallery; principles; FAQ; a closing photo with left-aligned text and the prototype notice inside it. Signed-in doctors see "Xin chào, <name>". Newsreader is used only for titles, step names and "Trước khi bắt đầu"; the rest is Be Vietnam Pro (D92). Buttons have the app's button format in white. Login still opens `/sessions`. |
| D104 | ASSUMED | Landing page details: clicking a thumbnail shows that photo and restarts the 3 seconds; the photos hold still while the pointer or keyboard focus is on the thumbnails, with reduced motion, and until the next photo has loaded. Signed-in buttons are "Vào ứng dụng" (header) and "Tạo phiên mới". The greeting uses the account menu's name (D101) and is "Xin chào" alone without one. Signing out now ends on `/` instead of `/login`. |
| D105 | CONFIRMED | The logo and app name in the header lead to the landing page `/` instead of the history page (user, 2026-12-22; changes the header link of D87). The header has a "Lịch sử phiên" link beside "Phiên mới" (icon only on narrow screens), hidden on the history page. |
| D106 | CONFIRMED | The landing page header stays on screen while scrolling: transparent over the top of the hero, then a floating box in the dark blue of the titles (`#122b3a`) with 10 px corners, like the hero thumbnails (user, 2026-12-22; first tried in `#0f4c6b`). To keep it from covering content, the walk's pictures sit slightly lower and its DOCX picture and the closing photo are slightly smaller than in mockup B. |
| D107 | CONFIRMED | The landing page's principles section is mockup B of `docs/design/principles-proposals/` (user, 2026-12-22): a sample report sheet over the doctor's photo, filled in for what the app does and blank for what it does not do. Compared with the mockup, the photo is smaller and the rows are compact so the section stays short. The two groups are separate sheets with their own title bars, blue with a tick and grey with a cross, so they are easy to tell apart on a phone (user asked for a stronger distinction, 2026-12-22). Visitors can confirm the sample's missing unit and edit one sample value; nothing is sent or stored. |

## Still open
| ID | Status | Question |
|---|---|---|
| D70 | PENDING | Clinical validation of field rules, field names and plausibility ranges (no clinician reviewer available; MVP is labelled unvalidated). |

## Authentication (2026-12-21)
| ID | Status | Decision |
|---|---|---|
| D88 | CONFIRMED | Login with Auth0 replaces "no authentication" (D17). (1) Login only, no sign-up in the app. ~~The project owner creates the doctors' accounts in the Auth0 dashboard and hands out the login details.~~ **Superseded by D108: an admin creates them in the app.** (2) ~~No per-user data in the MVP: every signed-in user sees the same history.~~ **Superseded by D90 (2026-12-21): each doctor sees only their own sessions.** (3) New dependencies: `@auth0/nextjs-auth0` (frontend) and `PyJWT[crypto]` (backend). (4) Secrets only in environment variables, entered by the user in the Vercel and Render dashboards; the value-to-place table is in `docs/AUTH0_SETUP.md`. (5) Tests run offline. |
| D89 | ASSUMED | Auth design (user approved 2026-12-21). The browser calls the Vercel origin only: a same-origin proxy `/api/*` adds the access token and forwards to `BACKEND_API_URL`, so audio and downloads need no custom headers. `/login` is the logged-out screen with one "Đăng nhập" button (Auth0 hosted login); the header shows "Đăng xuất" when signed in and no email. Application session: absolute 12 hours, no refresh tokens, access token never exposed to the browser. The API validates RS256 JWTs (issuer, audience, expiry) on every route except `/api/health`. Fail closed: `AUTH_PROVIDER` defaults to `auth0` and the app refuses to start without `AUTH0_DOMAIN` and `AUTH0_AUDIENCE`; `AUTH_PROVIDER=disabled` is for tests and local use and is ignored by a production frontend build. A browser navigation to an `/api/*` address while logged out is redirected to `/login` (detected by `Sec-Fetch-Mode: navigate`); the app's own `fetch` and `<audio>` calls get 401 JSON and the client sends the user to login. Vercel preview URLs cannot log in. |
| D90 | CONFIRMED | Per-doctor session history (user approved 2026-12-21; design `docs/superpowers/specs/2026-12-21-per-doctor-history-design.md`, plan `docs/plans/D90-per-doctor-history.md`). (1) The owner of a session is the Auth0 `sub` of the doctor who created it, stored in `sessions.owner_sub` (migration `0006_session_owner`). (2) Every session route checks the owner; another doctor's session, a session without an owner and a missing session all answer 404 `session_not_found`, so a doctor cannot learn that someone else's session exists. The history list and search show only the caller's sessions. (3) A token without a usable `sub` is refused with 401. With `AUTH_PROVIDER=disabled` every request acts as `local|dev`. (4) ~~Revocation for the MVP: block the user in Auth0; access ends when their application session ends, at most 12 hours.~~ **Superseded by D108: a lock in the app works at once.** (5) No per-doctor daily cap; the global D86 cap stays. (6) Sessions created before D90 have no owner and are invisible until `python -m scripts.assign_session_owner --owner-sub "<Auth0 user_id>"` gives them to one doctor. No admin view of sessions (D108 adds account management, still without access to session content), sharing between doctors or access audit log in the MVP. |
| D108 | CONFIRMED | Admin dashboard (user approved 2026-12-23; design `docs/superpowers/specs/2026-12-23-admin-dashboard-design.md`, plan `docs/plans/ADMIN-dashboard.md`). (1) `/admin` has accounts, usage overview and an action log. (2) An admin sees numbers only, never another doctor's sessions, patients, transcripts or reports. (3) An `accounts` table decides who may use the app and is checked on every request: a locked account or an Auth0 user who is not on the list gets 403, whatever Auth0 says. The lock is kept in the app only. (4) Accounts are locked, never deleted; an admin cannot lock their own. (5) Doctors set their password through an emailed Auth0 link; nobody else sees one. (6) The admin role is the permission `manage:accounts`, given in Auth0; removing it takes effect at the next sign-in (at most 12 hours). (7) `admin_actions` records who did what to which account and when, without old or new values. |
