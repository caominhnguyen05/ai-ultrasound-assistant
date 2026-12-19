import time
from pathlib import Path

import httpx

from app.ai.asr.base import ASRError, AsrResult

GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
_PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "whisper_prompt.txt"


class GroqASR:
    def __init__(
        self,
        api_key: str,
        model: str,
        client: httpx.Client | None = None,
        timeout_s: float = 30.0,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._client = client or httpx.Client(timeout=timeout_s)
        # D62: the prompt file is intentionally empty (no Whisper prompt); a non-empty file is sent.
        self._prompt = _PROMPT_PATH.read_text(encoding="utf-8").strip()

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> AsrResult:
        started = time.perf_counter()
        data = {
            "model": self._model,
            "language": "vi",
            "response_format": "verbose_json",
            "temperature": "0",
        }
        if self._prompt:
            data["prompt"] = self._prompt
        try:
            response = self._client.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {self._api_key}"},
                files={"file": (filename, audio, content_type)},
                data=data,
            )
        except httpx.TimeoutException as exc:
            raise ASRError("groq_timeout") from exc
        except httpx.HTTPError as exc:
            raise ASRError("groq_network") from exc
        if response.status_code != 200:
            raise ASRError(f"groq_http_{response.status_code}")
        try:
            body = response.json()
            text = str(body["text"]).strip()
            probs = [
                s["no_speech_prob"]
                for s in body.get("segments") or []
                if s.get("no_speech_prob") is not None
            ]
            duration = body.get("duration")
        except (ValueError, KeyError, TypeError) as exc:
            raise ASRError("groq_invalid_response") from exc
        return AsrResult(
            text=text,
            duration_s=float(duration) if duration is not None else None,
            max_no_speech_prob=max(probs) if probs else None,
            latency_ms=int((time.perf_counter() - started) * 1000),
            model=self._model,
        )
