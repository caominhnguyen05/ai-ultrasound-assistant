import json

import httpx
import pytest

from app.ai.extract.base import Candidate, ExtractorError, UtteranceInput
from app.ai.extract.mock import MockExtractor
from app.ai.extract.openrouter import OpenRouterExtractor
from app.ai.factory import build_extractor
from app.core.config import Settings
from app.domain.fields import load_registry

REG = load_registry()


def _u(text: str, id: str = "u1") -> list[UtteranceInput]:
    return [UtteranceInput(id=id, seq=1, text=text)]


def _triples(out):
    return [(c.field, c.value, c.unit) for c in out.candidates]


def test_mock_extractor_default_parses_clean_sentence():
    text = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"
    out = MockExtractor().extract(_u(text), REG)
    assert _triples(out) == [("lvidd", 48, "mm"), ("lvids", 32, "mm"), ("lvef", 62, "%")]
    assert all(c.quote in text and c.utterance_id == "u1" for c in out.candidates)


def test_mock_extractor_parses_whisper_uppercase_commas():
    text = "Cách số như sau, LVIDD, 48mm, LVIDS, 32mm, EF, 62%,"
    out = MockExtractor().extract(_u(text), REG)
    assert _triples(out) == [("lvidd", 48, "mm"), ("lvids", 32, "mm"), ("lvef", 62, "%")]


def test_mock_extractor_scripted_and_failures():
    cand = Candidate(field="lvids", value=48, unit="mm", quote="q", utterance_id="u1")
    seen = []
    ex = MockExtractor(scripted=[cand], on_call=seen.append)
    assert ex.extract(_u("x"), REG).candidates == [cand]
    assert seen and seen[0][0].text == "x"
    assert ex.received[0][0].id == "u1"
    with pytest.raises(ExtractorError) as e:
        MockExtractor(fail_kind="provider").extract(_u("x"), REG)
    assert e.value.kind == "provider"
    with pytest.raises(ExtractorError) as e:
        MockExtractor(fail_kind="schema").extract(_u("x"), REG)
    assert e.value.kind == "schema"


CONTENT = json.dumps(
    {
        "candidates": [
            {
                "field": "lvidd",
                "value": 48,
                "unit": "mm",
                "quote": "LVIDd 48 mm",
                "utterance_id": "u1",
            }
        ]
    }
)


def _or(handler) -> OpenRouterExtractor:
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return OpenRouterExtractor(api_key="k", model="openai/gpt-4.1-mini", client=client)


def test_openrouter_request_and_parse():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["body"] = json.loads(request.content)
        seen["auth"] = request.headers["authorization"]
        return httpx.Response(
            200,
            json={"model": "openai/gpt-4.1-mini", "choices": [{"message": {"content": CONTENT}}]},
        )

    out = _or(handler).extract(_u("LVIDd 48 mm"), REG)
    assert _triples(out) == [("lvidd", 48, "mm")]
    body = seen["body"]
    assert seen["auth"] == "Bearer k"
    assert body["model"] == "openai/gpt-4.1-mini" and body["temperature"] == 0
    assert body["response_format"]["type"] == "json_schema"
    assert body["response_format"]["json_schema"]["strict"] is True
    assert body["provider"] == {"zdr": True}
    system, user = body["messages"][0]["content"], body["messages"][1]["content"]
    assert all(k in system for k in ("lvidd", "lvids", "lvef"))
    assert "u1" in user and "LVIDd 48 mm" in user and "patient" not in user.lower()


@pytest.mark.parametrize("status", [429, 500])
def test_openrouter_http_errors_are_provider_errors(status):
    ex = _or(lambda r: httpx.Response(status, text="secret body"))
    with pytest.raises(ExtractorError) as e:
        ex.extract(_u("x"), REG)
    assert e.value.kind == "provider" and "secret body" not in str(e.value)


def test_openrouter_timeout_is_provider_error():
    def handler(_):
        raise httpx.ReadTimeout("slow")

    with pytest.raises(ExtractorError) as e:
        _or(handler).extract(_u("x"), REG)
    assert e.value.kind == "provider"


@pytest.mark.parametrize(
    "content",
    ["not json", json.dumps({"candidates": [{"field": "lvidd", "value": 48, "unit": "mm"}]})],
)
def test_openrouter_bad_content_is_schema_error(content):
    ex = _or(lambda r: httpx.Response(200, json={"choices": [{"message": {"content": content}}]}))
    with pytest.raises(ExtractorError) as e:
        ex.extract(_u("x"), REG)
    assert e.value.kind == "schema"


def test_build_extractor():
    db = "postgresql+psycopg://u:p@127.0.0.1:1/none"
    assert isinstance(build_extractor(Settings(database_url=db, _env_file=None)), MockExtractor)
    with pytest.raises(RuntimeError):
        build_extractor(Settings(database_url=db, llm_provider="openrouter", _env_file=None))


def test_mock_scripted_candidates_filtered_by_utterance():
    mine = Candidate(field="lvidd", value=48, unit="mm", quote="q", utterance_id="u1")
    other = Candidate(field="lvidd", value=50, unit="mm", quote="q", utterance_id="u2")
    out = MockExtractor(scripted=[mine, other]).extract(_u("x", id="u1"), REG)
    assert out.candidates == [mine]
