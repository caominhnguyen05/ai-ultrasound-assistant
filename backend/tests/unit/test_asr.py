import httpx
import pytest

from app.ai.asr.base import ASRError
from app.ai.asr.groq import GroqASR
from app.ai.asr.mock import MockASR
from app.ai.factory import build_asr
from app.core.config import Settings

DB = "postgresql+psycopg://u:p@127.0.0.1:1/none"


def test_mock_asr_cycles_scripted_transcripts():
    asr = MockASR(["a", "b"])
    texts = [asr.transcribe(b"x", "u.webm", "audio/webm").text for _ in range(3)]
    assert texts == ["a", "b", "a"]
    assert asr.calls == 3


def test_mock_asr_default_sentence():
    assert MockASR().transcribe(b"x", "u.webm", "audio/webm").text == (
        "LVIDd 48 mm, LVIDs 32 mm, EF 62%"
    )


def test_mock_asr_fail_raises():
    with pytest.raises(ASRError):
        MockASR(fail=True).transcribe(b"x", "u.webm", "audio/webm")


def _groq(handler) -> GroqASR:
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return GroqASR(api_key="test-key", model="whisper-large-v3", client=client)


def test_groq_parses_verbose_json():
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["path"] = request.url.path
        seen["auth"] = request.headers["authorization"]
        seen["body"] = request.content
        return httpx.Response(
            200,
            json={
                "text": " Cách số như sau, LVIDD, 48mm, LVIDS, 32mm, EF, 62%,",
                "duration": 13.4,
                "segments": [{"no_speech_prob": 0.0022}, {"no_speech_prob": 0.01}],
            },
        )

    result = _groq(handler).transcribe(b"audio", "u.webm", "audio/webm")
    assert result.text == "Cách số như sau, LVIDD, 48mm, LVIDS, 32mm, EF, 62%,"
    assert result.duration_s == 13.4
    assert result.max_no_speech_prob == 0.01
    assert seen["path"] == "/openai/v1/audio/transcriptions"
    assert seen["auth"] == "Bearer test-key"
    body = seen["body"]
    for part in (b"whisper-large-v3", b'name="language"', b"verbose_json", b'name="file"'):
        assert part in body
    assert b'name="temperature"' in body
    assert b'name="prompt"' not in body


def test_groq_http_500_raises_asr_error_without_body():
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="secret transcript")

    with pytest.raises(ASRError) as exc:
        _groq(handler).transcribe(b"a", "u.webm", "audio/webm")
    assert exc.value.code == "groq_http_500"
    assert "secret transcript" not in str(exc.value)


def test_groq_timeout_raises_asr_error():
    def handler(_: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow")

    with pytest.raises(ASRError) as exc:
        _groq(handler).transcribe(b"a", "u.webm", "audio/webm")
    assert exc.value.code == "groq_timeout"


def test_build_asr():
    assert isinstance(
        build_asr(Settings(database_url=DB, asr_provider="mock", _env_file=None)), MockASR
    )
    with pytest.raises(RuntimeError):
        build_asr(Settings(database_url=DB, asr_provider="groq", groq_api_key=None, _env_file=None))
