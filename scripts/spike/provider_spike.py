"""S0 provider spike: prove S3, Groq Whisper and OpenRouter are reachable.

Usage (repo root):
    backend/.venv/Scripts/python scripts/spike/provider_spike.py --audio <path>
        [--only s3|groq|openrouter]

Reads configuration from the environment, falling back to backend/.env.
Prints a Markdown report. Exit code 0 when every selected check passed, 1 otherwise.
Never prints keys or full presigned URLs. Synthetic data only.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import boto3
import httpx
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import dotenv_values

REPO_ROOT = Path(__file__).resolve().parents[2]
HTTP_TIMEOUT_S = 60.0
PRESIGN_EXPIRY_S = 300
GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
GROQ_PROMPT = "LVIDd, LVIDs, EF, LVEF, FS, LA, Ao, RV, PASP, mm, cm, phần trăm, mmHg"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
SPIKE_TRANSCRIPT = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"

EXTRACTION_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "field": {"type": "string"},
                    "value": {"type": "number"},
                    "unit": {"type": "string"},
                    "quote": {"type": "string"},
                },
                "required": ["field", "value", "unit", "quote"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["items"],
    "additionalProperties": False,
}

SYSTEM_PROMPT = (
    "You extract cardiac ultrasound measurements from a transcript. "
    "Return every measurement as an item with: field (the abbreviation as spoken, e.g. LVIDd), "
    "value (number), unit (as spoken, e.g. mm or %), quote (the exact transcript substring that "
    "states it). Use only what the transcript says; never invent values."
)


@dataclass
class CheckResult:
    name: str
    ok: bool
    lines: list[str] = field(default_factory=list)


def load_config() -> dict[str, str]:
    file_values = dotenv_values(REPO_ROOT / "backend" / ".env")
    keys = [
        "AWS_REGION",
        "AWS_S3_BUCKET",
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "GROQ_API_KEY",
        "GROQ_ASR_MODEL",
        "OPENROUTER_API_KEY",
        "OPENROUTER_MODEL",
    ]
    config = {k: (os.environ.get(k) or file_values.get(k) or "").strip() for k in keys}
    config["GROQ_ASR_MODEL"] = config["GROQ_ASR_MODEL"] or "whisper-large-v3"
    return config


def missing(config: dict[str, str], names: list[str]) -> list[str]:
    return [n for n in names if not config.get(n)]


def ms_since(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)


def check_s3(config: dict[str, str]) -> CheckResult:
    result = CheckResult("S3", ok=False)
    need = ["AWS_REGION", "AWS_S3_BUCKET", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]
    if gaps := missing(config, need):
        result.lines.append(f"Missing env vars: {', '.join(gaps)}")
        return result

    bucket = config["AWS_S3_BUCKET"]
    region = config["AWS_REGION"]
    key = f"spike/{uuid.uuid4()}.txt"
    body = b"synthetic spike object"
    client = boto3.client(
        "s3",
        region_name=region,
        aws_access_key_id=config["AWS_ACCESS_KEY_ID"],
        aws_secret_access_key=config["AWS_SECRET_ACCESS_KEY"],
    )
    result.lines.append(f"Region `{region}`, object key `{key}`")
    steps_ok: list[bool] = []

    def step(label: str, fn) -> object | None:
        start = time.perf_counter()
        try:
            value = fn()
        except (BotoCoreError, ClientError, httpx.HTTPError, AssertionError) as exc:
            elapsed = ms_since(start)
            result.lines.append(f"- {label}: FAIL ({type(exc).__name__}: {exc}) {elapsed} ms")
            steps_ok.append(False)
            return None
        result.lines.append(f"- {label}: pass, {ms_since(start)} ms")
        steps_ok.append(True)
        return value

    def put():
        resp = client.put_object(Bucket=bucket, Key=key, Body=body, ServerSideEncryption="AES256")
        assert resp.get("ServerSideEncryption") == "AES256", "object not encrypted"

    def get():
        data = client.get_object(Bucket=bucket, Key=key)["Body"].read()
        assert data == body, "content mismatch"

    def presign_and_fetch():
        url = client.generate_presigned_url(
            "get_object", Params={"Bucket": bucket, "Key": key}, ExpiresIn=PRESIGN_EXPIRY_S
        )
        resp = httpx.get(url, timeout=HTTP_TIMEOUT_S)
        assert resp.status_code == 200, f"HTTP {resp.status_code}"
        assert resp.content == body, "content mismatch"

    def delete():
        client.delete_object(Bucket=bucket, Key=key)

    step("put (SSE AES256)", put)
    step("get", get)
    step(f"presigned GET generated (expiry {PRESIGN_EXPIRY_S} s) and fetched", presign_and_fetch)
    step("delete", delete)
    result.ok = bool(steps_ok) and all(steps_ok)
    return result


def check_groq(config: dict[str, str], audio: Path | None) -> CheckResult:
    result = CheckResult("Groq", ok=False)
    if gaps := missing(config, ["GROQ_API_KEY"]):
        result.lines.append(f"Missing env vars: {', '.join(gaps)}")
        return result
    if audio is None or not audio.is_file():
        result.lines.append(f"Audio file not found: {audio}")
        return result

    model = config["GROQ_ASR_MODEL"]
    start = time.perf_counter()
    try:
        with audio.open("rb") as fh:
            resp = httpx.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {config['GROQ_API_KEY']}"},
                files={"file": (audio.name, fh)},
                data={
                    "model": model,
                    "language": "vi",
                    "response_format": "verbose_json",
                    "temperature": "0",
                    "prompt": GROQ_PROMPT,
                },
                timeout=HTTP_TIMEOUT_S,
            )
    except httpx.HTTPError as exc:
        result.lines.append(f"Request failed: {type(exc).__name__}: {exc}")
        return result
    latency = ms_since(start)
    result.lines.append(f"Model `{model}`, HTTP {resp.status_code}, {latency} ms")
    if resp.status_code != 200:
        result.lines.append(f"Error body: {resp.text[:500]}")
        return result

    payload = resp.json()
    text = (payload.get("text") or "").strip()
    segments = payload.get("segments") or []
    no_speech = max((s.get("no_speech_prob", 0.0) for s in segments), default=None)
    result.lines.append(f"Audio duration: {payload.get('duration')} s")
    result.lines.append(f"Transcript (synthetic): `{text}`")
    result.lines.append(f"Max no_speech_prob: {no_speech}")
    expected = ["LVIDd", "48", "LVIDs", "32"]
    found = {token: token.lower() in text.lower() for token in expected}
    result.lines.append(f"Expected tokens present: {found}")
    result.ok = all(found.values())
    return result


def _openrouter_call(config: dict[str, str], use_zdr: bool) -> httpx.Response:
    body: dict = {
        "model": config["OPENROUTER_MODEL"],
        "temperature": 0,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"Transcript: {SPIKE_TRANSCRIPT}"},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": "spike_extraction",
                "strict": True,
                "schema": EXTRACTION_SCHEMA,
            },
        },
    }
    if use_zdr:
        body["provider"] = {"zdr": True}
    return httpx.post(
        OPENROUTER_URL,
        headers={"Authorization": f"Bearer {config['OPENROUTER_API_KEY']}"},
        json=body,
        timeout=HTTP_TIMEOUT_S,
    )


def check_openrouter(config: dict[str, str]) -> CheckResult:
    result = CheckResult("OpenRouter", ok=False)
    if gaps := missing(config, ["OPENROUTER_API_KEY", "OPENROUTER_MODEL"]):
        result.lines.append(f"Missing env vars: {', '.join(gaps)}")
        return result

    zdr_accepted = False
    resp: httpx.Response | None = None
    for use_zdr in (True, False):
        start = time.perf_counter()
        try:
            resp = _openrouter_call(config, use_zdr)
        except httpx.HTTPError as exc:
            result.lines.append(
                f"Attempt zdr={use_zdr}: request failed: {type(exc).__name__}: {exc}"
            )
            resp = None
            continue
        result.lines.append(f"Attempt zdr={use_zdr}: HTTP {resp.status_code}, {ms_since(start)} ms")
        if resp.status_code == 200:
            zdr_accepted = use_zdr
            break
        result.lines.append(f"  Error body: {resp.text[:500]}")
    result.lines.append(f"ZDR accepted: {'yes' if zdr_accepted else 'no'}")
    if resp is None or resp.status_code != 200:
        return result

    payload = resp.json()
    result.lines.append(f"Model returned: `{payload.get('model')}`")
    try:
        content = payload["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        items = parsed["items"]
        assert isinstance(items, list)
        for item in items:
            assert set(item) == {"field", "value", "unit", "quote"}, f"bad keys {set(item)}"
    except (KeyError, IndexError, TypeError, json.JSONDecodeError, AssertionError) as exc:
        result.lines.append(f"Schema parse: FAIL ({type(exc).__name__}: {exc})")
        return result
    result.lines.append("Schema parse: ok")
    result.lines.append(f"Parsed items: `{json.dumps(items, ensure_ascii=False)}`")

    expected = {("lvidd", 48.0), ("lvids", 32.0), ("ef", 62.0)}
    got = {(str(i["field"]).lower(), float(i["value"])) for i in items}
    quotes_ok = all(str(i["quote"]) in SPIKE_TRANSCRIPT for i in items)
    result.lines.append(f"Matches expected 3 items: {got == expected}")
    result.lines.append(f"Quotes verbatim: {quotes_ok}")
    result.ok = got == expected and quotes_ok
    return result


def render(results: list[CheckResult]) -> str:
    out = ["# Provider spike report", ""]
    out.append(f"Date: {time.strftime('%Y-%m-%d %H:%M %Z')}")
    out.append("")
    for r in results:
        out.append(f"## {r.name}: {'PASS' if r.ok else 'FAIL'}")
        out.extend(r.lines)
        out.append("")
    overall = all(r.ok for r in results)
    out.append(f"**Overall: {'PASS' if overall else 'FAIL'}**")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--audio", type=Path, help="Synthetic audio file for the Groq check")
    parser.add_argument("--only", choices=["s3", "groq", "openrouter"])
    args = parser.parse_args(argv)

    config = load_config()
    selected = [args.only] if args.only else ["s3", "groq", "openrouter"]
    results: list[CheckResult] = []
    if "s3" in selected:
        results.append(check_s3(config))
    if "groq" in selected:
        results.append(check_groq(config, args.audio))
    if "openrouter" in selected:
        results.append(check_openrouter(config))

    sys.stdout.reconfigure(encoding="utf-8")
    print(render(results))
    return 0 if all(r.ok for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
