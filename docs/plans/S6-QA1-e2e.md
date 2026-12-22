# S6-QA1 Playwright end-to-end tests

Approved by the user 2026-12-22. Verification: the E2E run passes locally. Not part of CI.

## Stack under test
Next.js dev server -> FastAPI -> local PostgreSQL. Mock ASR and extractor, local audio store, `AUTH_PROVIDER=disabled`. Chrome with a fake microphone, so the real record button is used. No Groq, OpenRouter or S3 calls.

- `backend/tests/e2e/server.py` starts the app with mocks and one test-only route, `POST /__e2e/extractor {"fail": bool}`. Production code is unchanged.
- It needs `TEST_DATABASE_URL` and **empties that database**. It refuses a database that is not on localhost or has no "test" in its name.

## Scenarios (`frontend/e2e/`)
1. Happy path: create a session, dictate, blank fields need acknowledgement, finalize, download the DOCX.
2. Extraction failure: the report is not changed, finalize is blocked, "Thử lại" recovers.
3. Conflict: a manual value is kept against a new dictation, finalize is blocked until it is resolved.
4. Stale version: an edit in a second tab makes finalize in the first tab fail closed.

## Run (from `frontend/`)
`npm run e2e` (Python from `../backend/.venv`, or set `E2E_PYTHON`).
