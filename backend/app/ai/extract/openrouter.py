import json
import time
from pathlib import Path

import httpx
from pydantic import ValidationError

from app.ai.extract.base import Candidate, ExtractionOutput, ExtractorError, UtteranceInput
from app.ai.extract.output_schema import build_output_schema
from app.domain.fields import FieldDef, Registry

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
_PROMPT_PATH = Path(__file__).resolve().parents[1] / "prompts" / "extract_v2.md"


def catalogue_line(f: FieldDef) -> str:
    line = f"- {f.key} [{f.type}] {f.label_vi}"
    if f.type == "number":
        line += f"; unit {f.unit}"
        if f.conversions:
            line += f" (also {', '.join(c.unit for c in f.conversions)})"
        spoken = [a for a in f.aliases if a != f.label_vi]
        if spoken:
            line += f"; spoken as {', '.join(spoken)}"
    if f.options:
        line += "; options " + ", ".join(f"{o.code}={o.label_vi}" for o in f.options)
    if f.detail_label:
        line += f"; text part: {f.detail_label}"
    return line


def _system_message(registry: Registry) -> str:
    lines = [_PROMPT_PATH.read_text(encoding="utf-8").strip(), "", "Field catalogue:"]
    lines += [catalogue_line(f) for f in registry.all()]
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
