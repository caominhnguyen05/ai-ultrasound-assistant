import json
import time
from pathlib import Path

import httpx
from pydantic import ValidationError

from app.ai.extract.base import Candidate, ExtractionOutput, ExtractorError, UtteranceInput
from app.ai.extract.output_schema import build_output_schema
from app.domain.fields import Registry

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
_PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "extract_v1.md"


def _system_message(registry: Registry) -> str:
    lines = [_PROMPT_PATH.read_text(encoding="utf-8").strip(), "", "Field catalogue:"]
    for f in registry.all():
        lines.append(f"- {f.key}: {f.label_vi}; unit {f.unit}; spoken as {', '.join(f.aliases)}")
    return "\n".join(lines)


class OpenRouterExtractor:
    def __init__(
        self,
        api_key: str,
        model: str,
        client: httpx.Client | None = None,
        timeout_s: float = 45.0,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self.model_name = model
        self._client = client or httpx.Client(timeout=timeout_s)

    def extract(self, utterances: list[UtteranceInput], registry: Registry) -> ExtractionOutput:
        started = time.perf_counter()
        user = json.dumps(
            {"utterances": [{"id": u.id, "text": u.text} for u in utterances]},
            ensure_ascii=False,
        )
        body = {
            "model": self._model,
            "temperature": 0,
            "messages": [
                {"role": "system", "content": _system_message(registry)},
                {"role": "user", "content": user},
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "extraction",
                    "strict": True,
                    "schema": build_output_schema(registry),
                },
            },
            "provider": {"zdr": True},
        }
        try:
            resp = self._client.post(
                OPENROUTER_URL,
                headers={"Authorization": f"Bearer {self._api_key}"},
                json=body,
            )
        except httpx.TimeoutException as exc:
            raise ExtractorError("provider", "openrouter_timeout") from exc
        except httpx.HTTPError as exc:
            raise ExtractorError("provider", "openrouter_network") from exc
        if resp.status_code != 200:
            raise ExtractorError("provider", f"openrouter_http_{resp.status_code}")
        try:
            payload = resp.json()
            content = payload["choices"][0]["message"]["content"]
            raw = json.loads(content)["candidates"]
            candidates = [Candidate.model_validate(c) for c in raw]
        except (ValueError, KeyError, IndexError, TypeError, ValidationError) as exc:
            raise ExtractorError("schema", "openrouter_invalid_output") from exc
        return ExtractionOutput(
            candidates=candidates,
            latency_ms=int((time.perf_counter() - started) * 1000),
            model=str(payload.get("model") or self._model),
        )
