import logging
import uuid

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.ai.extract.base import Candidate, ExtractionOutput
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
    for f in (fields[k] for k in ("lvidd", "lvids", "lvef")):
        assert f["status"] == "recorded" and f["source"] == "dictation"
        assert f["evidence"][0]["utterance_id"] == utt["id"]
        assert f["evidence"][0]["quote"] in SENTENCE
    assert [tuple(r) for r in runs(app)] == [("applied", 1, 2, "extract_v2")]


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
    assert all(
        f["status"] == "unrecorded"
        for f in body["report"]["state"]["fields"].values()
        if f["source"] != "default"
    )
    assert [tuple(r) for r in runs(app)] == [(outcome, 1, None, "extract_v2")]


def test_no_included_utterances_is_noop(env):
    app, client, sid = env
    app.state.asr = MockASR([""])
    upload(client, sid)
    body = extract(client, sid)
    assert body["outcome"] == "noop" and body["report"]["version"] == 1
    assert app.state.extractor.received == [] and runs(app) == []


def statuses(app):
    with app.state.engine.connect() as conn:
        rows = conn.execute(text("SELECT seq, extract_status FROM utterances ORDER BY seq"))
        return [tuple(r) for r in rows]


def test_utterance_excluded_during_call_is_not_used(env):
    app, client, sid = env
    upload(client, sid)

    def exclude(_):
        with app.state.engine.begin() as conn:
            conn.execute(text("UPDATE utterances SET included = false"))

    app.state.extractor = MockExtractor(on_call=exclude)
    body = extract(client, sid)
    assert body["outcome"] == "noop" and body["report"]["version"] == 1
    assert body["report"]["state"]["fields"]["lvidd"]["status"] == "unrecorded"
    assert statuses(app) == [(1, "done")]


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
    app.state.asr = MockASR(["LVIDd 30 mm"])
    second = upload(client, sid, 2)
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids", value=32, unit="mm", quote="LVIDs 32 mm", utterance_id=first["id"]
            ),
            Candidate(
                field="lvids", value=30, unit="mm", quote="LVIDd 30 mm", utterance_id=second["id"]
            ),
        ]
    )
    body = extract(client, sid)
    lvids = body["report"]["state"]["fields"]["lvids"]
    assert lvids["value"] == 32 and lvids["warnings"] == ["newer_value_rejected"]
    assert [(r["field"], r["reason"]) for r in body["rejected"]] == [("lvids", "binding")]


def test_each_utterance_extracted_alone(env):
    app, client, sid = env
    first = upload(client, sid, 1)
    extract(client, sid)
    app.state.asr = MockASR(["LVIDd 50 mm"])
    second = upload(client, sid, 2)
    body = extract(client, sid)
    sent = [[u.id for u in call] for call in app.state.extractor.received]
    assert sent == [[first["id"]], [second["id"]]]
    assert body["report"]["version"] == 3
    assert body["report"]["state"]["fields"]["lvidd"]["value"] == 50
    assert body["report"]["state"]["fields"]["lvef"]["value"] == 62


def test_second_extract_without_new_utterance_is_noop(env):
    app, client, sid = env
    upload(client, sid)
    extract(client, sid)
    body = extract(client, sid)
    assert body["outcome"] == "noop" and body["report"]["version"] == 2
    assert len(app.state.extractor.received) == 1


def test_failed_utterance_retried_alone_and_others_kept(env):
    app, client, sid = env
    first = upload(client, sid, 1)
    extract(client, sid)
    app.state.asr = MockASR(["LVIDd 50 mm"])
    second = upload(client, sid, 2)
    app.state.extractor = MockExtractor(fail_kind="provider")
    body = extract(client, sid)
    assert body["outcome"] == "failed_provider"
    assert body["report"]["utterance_basis"] == [first["id"]]
    assert body["report"]["state"]["fields"]["lvidd"]["value"] == 48
    assert statuses(app) == [(1, "done"), (2, "failed")]
    app.state.extractor = MockExtractor()
    body = extract(client, sid)
    assert body["outcome"] == "applied"
    assert [[u.id for u in call] for call in app.state.extractor.received] == [[second["id"]]]
    assert set(body["report"]["utterance_basis"]) == {first["id"], second["id"]}
    assert body["report"]["state"]["fields"]["lvidd"]["value"] == 50


def test_later_value_in_same_utterance_wins(env):
    app, client, sid = env
    app.state.asr = MockASR(["EF 60%, à nhầm, EF 58%"])
    uid = upload(client, sid)["id"]
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(field="lvef", value=58, unit="%", quote="EF 58%", utterance_id=uid),
            Candidate(field="lvef", value=60, unit="%", quote="EF 60%", utterance_id=uid),
        ]
    )
    body = extract(client, sid)
    assert body["report"]["state"]["fields"]["lvef"]["value"] == 58


class _FixedExtractor:
    """Returns the same candidates for every call, whatever utterance it receives."""

    model_name = "fixed"

    def __init__(self, candidates):
        self._candidates = candidates

    def extract(self, utterances, registry):
        return ExtractionOutput(candidates=list(self._candidates), latency_ms=1, model="fixed")


def test_candidate_for_other_utterance_is_rejected(env):
    app, client, sid = env
    first = upload(client, sid, 1)
    extract(client, sid)
    app.state.asr = MockASR(["LVIDs 30 mm"])
    upload(client, sid, 2)
    app.state.extractor = _FixedExtractor(
        [
            Candidate(
                field="lvidd", value=48, unit="mm", quote="LVIDd 48 mm", utterance_id=first["id"]
            )
        ]
    )
    body = extract(client, sid)
    assert ("lvidd", "schema") in [(r["field"], r["reason"]) for r in body["rejected"]]
    lvidd = body["report"]["state"]["fields"]["lvidd"]
    assert lvidd["evidence"][0]["utterance_id"] == first["id"]
    assert body["report"]["state"]["fields"]["lvids"]["value"] == 32


def test_utterance_without_values_is_marked_done(env):
    app, client, sid = env
    app.state.asr = MockASR(["Tôi tên là A, hôm nay trời đẹp"])
    uid = upload(client, sid)["id"]
    body = extract(client, sid)
    assert body["outcome"] == "applied" and body["report"]["utterance_basis"] == [uid]
    assert all(
        f["status"] == "unrecorded"
        for f in body["report"]["state"]["fields"].values()
        if f["source"] != "default"
    )
    assert statuses(app) == [(1, "done")]


def test_rejected_lists_all_included_utterances(env):
    app, client, sid = env
    app.state.asr = MockASR(["LVIDd 48 mm, LVIDs 32 mm"])
    first = upload(client, sid, 1)
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids", value=48, unit="mm", quote="LVIDd 48 mm", utterance_id=first["id"]
            )
        ]
    )
    extract(client, sid)
    app.state.asr = MockASR(["EF 62%"])
    upload(client, sid, 2)
    app.state.extractor = MockExtractor()
    body = extract(client, sid)
    assert [(r["field"], r["utterance_id"]) for r in body["rejected"]] == [("lvids", first["id"])]


def test_extract_rebuilds_when_a_done_utterance_left_the_included_set(env):
    app, client, sid = env
    upload(client, sid)
    extract(client, sid)
    with app.state.engine.begin() as conn:
        conn.execute(text("UPDATE utterances SET included = false"))
    body = extract(client, sid)
    assert body["outcome"] == "applied" and body["report"]["utterance_basis"] == []
    assert body["report"]["state"]["fields"]["lvidd"]["status"] == "unrecorded"
    assert len(app.state.extractor.received) == 1


FULL = [
    "Chất lượng hình ảnh trung bình. Nhịp tim 78 lần/phút.",
    "LVIDd 5,2 cm, EF 52%.",
    "Van hai lá hở nhẹ.",
    "Kết luận: giãn nhẹ thất trái.",
]


def test_full_mock_case_fills_all_sections(env):
    app, client, sid = env
    app.state.asr = MockASR(FULL)
    ids = [upload(client, sid, seq)["id"] for seq in range(1, 5)]

    def cand(i, field, quote, **kw):
        return Candidate(field=field, quote=quote, utterance_id=ids[i], **kw)

    app.state.extractor = MockExtractor(
        scripted=[
            cand(0, "image_quality", "Chất lượng hình ảnh trung bình", options=["fair"]),
            cand(0, "heart_rate", "Nhịp tim 78 lần/phút", value=78, unit="lần/phút"),
            cand(1, "lvidd", "LVIDd 5,2 cm", value=5.2, unit="cm"),
            cand(1, "lvef", "EF 52%", value=52, unit="%"),
            cand(2, "mitral_valve", "Van hai lá hở nhẹ", options=["regurgitation"], text="nhẹ"),
            cand(3, "conclusions", "giãn nhẹ thất trái", text="giãn nhẹ thất trái"),
        ]
    )
    body = extract(client, sid)
    assert body["outcome"] == "applied" and body["rejected"] == []
    fields = client.get(f"/api/sessions/{sid}").json()["report"]["state"]["fields"]
    assert fields["image_quality"]["value"] == "fair"
    assert (fields["heart_rate"]["value"], fields["heart_rate"]["status"]) == (78, "recorded")
    lvidd = fields["lvidd"]
    assert (lvidd["value"], lvidd["unit"], lvidd["original"]) == (52, "mm", "5,2 cm")
    assert (fields["mitral_valve"]["value"], fields["mitral_valve"]["detail"]) == (
        ["regurgitation"],
        "nhẹ",
    )
    assert fields["conclusions"]["value"] == ["Giãn nhẹ thất trái"]
    assert (fields["method"]["value"], fields["method"]["source"]) == ("transthoracic", "default")
    assert fields["recommendations"]["status"] == "unrecorded"


def test_session_detail_lists_stored_rejections(env):
    app, client, sid = env
    utt = upload(client, sid)
    app.state.extractor = MockExtractor(
        scripted=[
            Candidate(
                field="lvids", value=48, unit="mm", quote="LVIDd 48 mm", utterance_id=utt["id"]
            )
        ]
    )
    extract(client, sid)
    detail = client.get(f"/api/sessions/{sid}").json()
    assert [(r["field"], r["value"], r["reason"]) for r in detail["rejected"]] == [
        ("lvids", 48, "binding")
    ]
    with app.state.engine.begin() as conn:
        conn.execute(text("UPDATE utterances SET included = false"))
    extract(client, sid)
    assert client.get(f"/api/sessions/{sid}").json()["rejected"] == []
