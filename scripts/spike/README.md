# Provider spike (S0-INFRA2)

One-off script that proves the three cloud providers are reachable with this project's settings:

- **S3**: put a small object with SSE (AES256), get it back, generate a 300 s presigned GET and fetch it, delete it.
- **Groq**: transcribe a synthetic Vietnamese audio file with Whisper (`language=vi`, `verbose_json`, glossary prompt); reports latency, duration, transcript and max `no_speech_prob`.
- **OpenRouter**: JSON-schema structured extraction of `{field, value, unit, quote}` from a fixed synthetic transcript; tries zero-data-retention routing (`provider.zdr`) first and retries once without it.

It never prints keys or presigned URLs. Synthetic data only.

## Environment variables
Read from the shell, falling back to `backend/.env` (git-ignored):
`AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GROQ_API_KEY`, `GROQ_ASR_MODEL` (default `whisper-large-v3`), `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`.

## Run (repo root)
```
backend/.venv/Scripts/python scripts/spike/provider_spike.py --audio fixtures/synthetic/spike/utt01.m4a
backend/.venv/Scripts/python scripts/spike/provider_spike.py --only s3
```
Exit code 0 when every selected check passes, 1 otherwise. Real calls cost a fraction of a cent.
