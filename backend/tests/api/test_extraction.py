import logging
import uuid

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.ai.extract.base import Candidate
from app.ai.extract.mock import MockExtractor
from app.storage.audio_store import LocalAudioStore

BODY = {"patient_name": "Nguyễn Văn Thử", "patient_code": "BN001", "synthetic_confirmed": True}
SENTENCE = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"


@pytest.fixture
def env(db_app, db_client, tmp_path):
    db_app.state.asr = MockASR()
    db_app.state.extractor = MockExtractor()
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    sid = db_client.post("/api/sessions", json=BODY).json()["id"]
    return db_app, db_client, sid


def upload(client, sid, seq=1):
    r = client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": str(seq)},
        files={"audio": ("r.webm", b"audio", "audio/webm")},
    )
    assert r.status_code == 201
    return r.json()


def extract(client, sid):
    r = client.post(f"/api/sessions/{sid}/extract")
    assert r.status_code == 200, r.text
    return r.json()


def runs(app):
    with app.state.engine.connect() as conn:
        return conn.execute(
            text(
                "SELECT outcome, base_version, result_version, prompt_version FROM extraction_runs"
                " ORDER BY created_at"
            )
        ).all()


def test_extract_fills_three_fields(env):
    app, client, sid = env
    utt = upload(client, sid)
    body = extract(client, sid)
    assert body["outcome"] == "applied" and body["rejected"] == []
    report = body["report"]
    assert report["version"] == 2 and report["utterance_basis"] == [utt["id"]]
    fields = report["state"]["fields"]
    assert [(fields[k]["value"], fields[k]["unit"]) for k in ("lvidd", "lvids", "lvef")] == [
        (48, "mm"),
        (32, "mm"),
        (62, "%"),
    ]
    for f in fields.values():
        assert f["status"] == "recorded" and f["source"] == "dictation"
        assert f["evidence"][0]["utterance_id"] == utt["id"]
        assert f["evidence"][0]["quote"] in SENTENCE
    assert [tuple(r) for r in runs(app)] == [("applied", 1, 2, "extract_v1")]


def test_later_utterance_overrides_value(env):
    app, client, sid = env
    upload(client, sid, 1)
    extract(client, sid)
    app.state.asr = MockASR(["LVIDd 50 mm"])
    upload(client, sid, 2)
    body = extract(client, sid)
    fields = body["report"]["state"]["fields"]
    assert body["report"]["version"] == 3
    assert fields["lvidd"]["value"] == 50 and fields["lvids"]["value"] == 32


def test_misbound_candidate_rejected_and_listed(env):
    app, client, sid = env
    app.state.asr = MockASR(["LVIDd 48 mm, LVIDs 32 mm"])
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids",
                value=48,
                unit="mm",
                quote="LVIDd 48 mm, LVIDs 32 mm",
                utterance_id=upload(client, sid)["id"],
            )
        ]
    )
    body = extract(client, sid)
    assert [(r["field"], r["reason"]) for r in body["rejected"]] == [("lvids", "binding")]
    assert body["report"]["state"]["fields"]["lvids"]["status"] == "unrecorded"


@pytest.mark.parametrize(
    "kind,outcome", [("provider", "failed_provider"), ("schema", "failed_schema")]
)
def test_provider_or_schema_error_leaves_report_unchanged(env, kind, outcome):
    app, client, sid = env
    upload(client, sid)
    app.state.extractor = MockExtractor(fail_kind=kind)
    body = extract(client, sid)
    assert body["outcome"] == outcome and body["report"]["version"] == 1
    assert all(f["status"] == "unrecorded" for f in body["report"]["state"]["fields"].values())
    assert [tuple(r) for r in runs(app)] == [(outcome, 1, None, "extract_v1")]


def test_no_included_utterances_is_noop(env):
    app, client, sid = env
    app.state.asr = MockASR([""])
    upload(client, sid)
    body = extract(client, sid)
    assert body["outcome"] == "noop" and body["report"]["version"] == 1
    assert app.state.extractor.received == [] and runs(app) == []


def test_stale_run_is_discarded(env):
    app, client, sid = env
    upload(client, sid)

    def exclude(_):
        with app.state.engine.begin() as conn:
            conn.execute(text("UPDATE utterances SET included = false"))

    app.state.extractor = MockExtractor(on_call=exclude)
    body = extract(client, sid)
    assert body["outcome"] == "discarded_stale" and body["report"]["version"] == 1
    assert [r[0] for r in runs(app)] == ["discarded_stale"]


def test_llm_called_without_open_connection(env):
    app, client, sid = env
    upload(client, sid)
    checked_out = []
    app.state.extractor = MockExtractor(
        on_call=lambda _: checked_out.append(app.state.engine.pool.checkedout())
    )
    extract(client, sid)
    assert checked_out == [0]


def test_section_i_never_sent_to_extractor(env):
    app, client, sid = env
    upload(client, sid)
    extract(client, sid)
    sent = repr(app.state.extractor.received)
    assert "Nguyễn" not in sent and "BN001" not in sent and SENTENCE in sent


def test_logs_have_no_transcript_or_values(env, caplog):
    app, client, sid = env
    with caplog.at_level(logging.DEBUG):
        upload(client, sid)
        extract(client, sid)
    assert "LVIDd" not in caplog.text and "Nguyễn" not in caplog.text
    assert any(r.name == "app.extraction" for r in caplog.records)


def test_unknown_session_404(env):
    _, client, _ = env
    assert client.post(f"/api/sessions/{uuid.uuid4()}/extract").status_code == 404


def test_newer_rejected_value_keeps_old_value_with_warning(env):
    app, client, sid = env
    first = upload(client, sid, 1)
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids", value=32, unit="mm", quote="LVIDs 32 mm", utterance_id=first["id"]
            )
        ]
    )
    extract(client, sid)
    app.state.asr = MockASR(["LVIDx 30 mm"])
    second = upload(client, sid, 2)
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids", value=32, unit="mm", quote="LVIDs 32 mm", utterance_id=first["id"]
            ),
            Candidate(
                field="lvids", value=30, unit="mm", quote="LVIDx 30 mm", utterance_id=second["id"]
            ),
        ]
    )
    body = extract(client, sid)
    lvids = body["report"]["state"]["fields"]["lvids"]
    assert lvids["value"] == 32 and lvids["warnings"] == ["newer_value_rejected"]
    assert [(r["field"], r["reason"]) for r in body["rejected"]] == [("lvids", "binding")]
