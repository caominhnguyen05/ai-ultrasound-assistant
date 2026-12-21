from app.ai.asr.base import AsrResult
from scripts.eval import PacedASR


class _Fake:
    def transcribe(self, audio, filename, content_type):
        return AsrResult(
            text=filename, duration_s=None, max_no_speech_prob=None, latency_ms=1, model="fake"
        )


def test_paced_asr_waits_between_calls_but_not_before_the_first():
    waits = []
    asr = PacedASR(_Fake(), pause_s=7, sleep=waits.append)
    assert asr.transcribe(b"", "a", "x").text == "a"
    assert asr.transcribe(b"", "b", "x").text == "b"
    assert asr.transcribe(b"", "c", "x").text == "c"
    assert waits == [7, 7]
