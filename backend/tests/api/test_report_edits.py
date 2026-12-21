import uuid
from io import BytesIO
from unittest.mock import Mock

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.ai.extract.mock import MockExtractor
from app.storage.audio_store import LocalAudioStore, S3AudioStore

BODY = {"patient_name": "Synthetic", "patient_code": "S3", "synthetic_confirmed": True}
EF = {"op": "set", "field": "lvef", "value": 60, "unit": "%"}
NAME = {"op": "patient", "field": "patient_name", "value": "Synthetic B"}


@pytest.fixture
def case(db_client, db_app, tmp_path):
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    db_app.state.asr = MockASR(["EF 62%", "EF 55%", "LVIDd 48 mm"])
    sid = db_client.post("/api/sessions", json=BODY).json()["id"]
    return db_client, db_app.state, f"/api/sessions/{sid}"


def upload(case, seq=1):
    c, _, url = case
    r = c.post(
        url + "/utterances", data={"seq": seq}, files={"audio": ("r.webm", b"sample", "audio/webm")}
    )
    assert r.status_code == 201
    return r.json()


def extract(case):
    c, _, url = case
    r = c.post(url + "/extract")
    assert r.status_code == 200
    return r.json()["report"]


def patch(case, version, *changes, status=200):
    c, _, url = case
    r = c.patch(url + "/report", json={"expected_version": version, "changes": changes})
    assert r.status_code == status, r.text
    return r.json()


def toggle(case, u, version, included):
    c, _, url = case
    r = c.patch(
        url + "/utterances/" + u["id"], json={"expected_version": version, "included": included}
    )
    assert r.status_code == 200, r.text
    return r.json()


def ef(report):
    return report["state"]["fields"]["lvef"]


@pytest.mark.parametrize("choice,expected", [("keep_manual", 60), ("use_dictation", 55)])
def test_manual_then_new_dictation(case, choice, expected):
    c, _, url = case
    first = upload(case)
    assert ef(extract(case))["value"] == 62
    saved = patch(case, 2, EF, NAME, {"op": "note", "field": "lvef_note", "value": "test"})
    assert saved["version"] == 3 and saved["utterance_basis"] == [first["id"]]
    assert ef(saved)["conflict"] is None and ef(saved)["evidence"] == []
    assert ef(saved)["reviewed"][0]["quote"] == "EF 62%"
    assert c.get("/api/sessions").json()["items"][0]["patient_name"] == "Synthetic B"
    second = upload(case, 2)
    conflict = ef(extract(case))
    assert conflict["value"] == 60 and conflict["conflict"][0]["value"] == 55
    assert conflict["conflict"][0]["evidence"][0]["utterance_id"] == second["id"]
    resolve = {"op": "resolve", "field": "lvef", "choice": choice}
    assert ef(patch(case, 4, resolve))["value"] == expected
    patch(case, 5, resolve, status=409)
    toggle(case, second, 5, False)
    assert ef(toggle(case, second, 6, True)["report"])["conflict"] is None
    upload(case, 3)
    extract(case)
    final = c.get(url).json()["report"]
    assert ef(final)["conflict"] is None and ef(final)["value"] == expected
    assert final["state"]["notes"] == {"lvef_note": "test"}
    assert final["state"]["section_i"]["patient_name"] == "Synthetic B"


def test_clear_and_rebuild(case):
    c, app, url = case
    u = upload(case)
    extract(case)
    patch(case, 2, {"field": "lvef", "op": "clear"})
    app.asr = MockASR(["LVIDd 48 mm"])
    second = upload(case, 2)
    extract(case)
    field = ef(c.get(url).json()["report"])
    assert field["source"] == "manual" and field["value"] is None
    assert field["status"] == "unrecorded" and field["conflict"] is None
    detail = toggle(case, second, 4, False)
    assert detail["report"]["state"]["fields"]["lvidd"]["value"] is None
    assert detail["report"]["utterance_basis"] == [u["id"]]
    assert detail["utterances"][1]["asr_text"] == "LVIDd 48 mm"
    assert c.get(url + "/utterances/" + second["id"] + "/audio").content == b"sample"
    assert toggle(case, second, 5, False)["report"]["version"] == 5
    assert toggle(case, second, 5, True)["report"]["state"]["fields"]["lvidd"]["value"] == 48
    assert len(app.extractor.received) == 2


@pytest.mark.parametrize(
    "change",
    [
        {**EF, "value": "60"},
        {**EF, "unit": "mm"},
        {**EF, "value": True},
        {**EF, "evidence": []},
        {**EF, "field": "unknown"},
        {**EF, "detail": "wrong"},
        NAME,
        {"op": "set", "field": "image_quality", "value": "unknown"},
        {"op": "set", "field": "modalities", "value": ["2D", "2D"]},
        {"op": "patient", "field": "patient_code", "value": " "},
        {"op": "note", "field": "method_note", "value": "no"},
    ],
)
def test_invalid_atomic(case, change):
    c, _, url = case
    error = patch(case, 1, NAME, change, status=422)
    assert "Synthetic" not in str(error)
    assert c.get(url).json()["report"]["version"] == 1
    assert c.get("/api/sessions").json()["items"][0]["patient_name"] == "Synthetic"


def test_late_extraction(case):
    _, app, _ = case
    upload(case)
    app.extractor = MockExtractor(on_call=lambda _: patch(case, 1, EF))
    report = extract(case)
    assert ef(report)["value"] == 60 and ef(report)["conflict"][0]["value"] == 62
    patch(case, 2, NAME, status=409)


def test_excluded_during_extraction(case):
    _, app, _ = case
    u = upload(case)
    app.extractor = MockExtractor(on_call=lambda _: toggle(case, u, 1, False))
    assert ef(extract(case))["value"] is None
    assert ef(toggle(case, u, 2, True)["report"])["value"] == 62
    assert len(app.extractor.received) == 1


def test_retry_and_exclusion(case):
    c, app, url = case
    app.asr = MockASR(fail=True)
    u = upload(case)
    path = url + "/utterances/" + u["id"] + "/retry"
    assert c.post(path).json()["asr_status"] == "failed"

    class Concurrent(MockASR):
        def transcribe(self, *args):
            assert c.post(path).status_code == 409
            toggle(case, u, 1, False)
            return super().transcribe(*args)

    app.asr = Concurrent()
    result = c.post(path).json()
    assert result["asr_status"] == "done" and not result["included"]
    assert result["id"] == u["id"] and result["seq"] == 1
    assert c.post(path).status_code == 409
    assert len(c.get(url).json()["utterances"]) == 1


def test_expired_retry_silence_and_wrong_session(case):
    c, app, url = case
    app.asr = MockASR(fail=True)
    u = upload(case)
    path = "/utterances/" + u["id"]
    other = "/api/sessions/" + c.post("/api/sessions", json=BODY).json()["id"]
    assert c.post(other + path + "/retry").status_code == 404
    assert c.patch(other + path, json={"expected_version": 1, "included": False}).status_code == 404
    with app.engine.begin() as conn:
        conn.execute(
            text("""UPDATE utterances SET asr_status='pending',
            asr_meta=jsonb_build_object('retry_until',0) WHERE id=:id"""),
            {"id": uuid.UUID(u["id"])},
        )
    app.asr = MockASR([" "])
    assert not c.post(url + path + "/retry").json()["included"]
    assert c.patch(url + path, json={"expected_version": 1, "included": True}).status_code == 409


def test_read_limits(tmp_path):
    local = LocalAudioStore(tmp_path)
    local.put("test", b"1234", "audio/webm")
    with pytest.raises(ValueError):
        local.read("test", 3)
    client = Mock()
    body = BytesIO(b"1234")
    client.get_object.return_value = {"Body": body}
    with pytest.raises(ValueError):
        S3AudioStore("bucket", "region", client).read("test", 3)
    assert body.closed and client.get_object.call_args.kwargs["Range"] == "bytes=0-3"


def test_legacy_report_mixed_edits_and_warnings(case):
    c, app, url = case
    with app.engine.begin() as conn:
        conn.execute(
            text("""UPDATE reports SET state=jsonb_set(state - 'notes','{fields}',
            jsonb_build_object('lvef',state->'fields'->'lvef','lvidd',state->'fields'->'lvidd',
            'lvids',state->'fields'->'lvids'))""")
        )
    changes = [
        {"op": "set", "field": "fs", "value": 75, "unit": "%"},
        {"op": "set", "field": "lvidd", "value": 48, "unit": "mm"},
        {"op": "set", "field": "lvids", "value": 32, "unit": "mm"},
        {"op": "set", "field": "mitral_valve", "value": ["regurgitation"], "detail": "Synthetic"},
        {"op": "set", "field": "conclusions", "value": ["B", "A"]},
        {"op": "set", "field": "image_quality", "value": "fair"},
        {"op": "not_assessed", "field": "chambers"},
        {"op": "note", "field": "lvef_note", "value": "Synthetic"},
    ]
    saved = patch(case, 1, *changes)
    assert saved["version"] == 2 and patch(case, 2, *changes) == saved
    fields = c.get(url).json()["report"]["state"]["fields"]
    assert fields["fs"]["warnings"] == ["range", "fs_mismatch"]
    assert fields["conclusions"]["value"] == ["B", "A"]
    assert fields["mitral_valve"]["detail"] == "Synthetic"
    assert fields["chambers"]["status"] == "not_assessed"
    corrected = patch(case, 2, {**changes[0], "value": 33})
    assert not corrected["state"]["fields"]["fs"]["warnings"]


def test_late_failure_cannot_erase_success(case):
    _, app, _ = case
    upload(case)

    def finish(_):
        app.extractor = MockExtractor()
        assert ef(extract(case))["value"] == 62

    app.extractor = MockExtractor(fail_kind="provider", on_call=finish)
    assert ef(extract(case))["value"] == 62
    assert ef(extract(case))["value"] == 62
    assert len(app.extractor.received) == 1


def test_missing_stored_audio(case):
    c, app, url = case
    app.asr = MockASR(fail=True)
    u = upload(case)
    app.audio_store = Mock()
    app.audio_store.read.side_effect = FileNotFoundError
    path = url + "/utterances/" + u["id"] + "/retry"
    assert c.post(path).json()["error_code"] == "storage_failed"
    assert c.post(path).status_code == 404
    assert app.asr.calls == 1


TOO_LONG = "x" * 2001
AT_LIMIT = "x" * 2000


@pytest.mark.parametrize(
    "change",
    [
        {"op": "note", "field": "lvidd_note", "value": TOO_LONG},
        {"op": "patient", "field": "referring_doctor", "value": TOO_LONG},
        {"op": "set", "field": "recommendations", "value": TOO_LONG},
        {"op": "set", "field": "pericardium_other", "value": "present", "detail": TOO_LONG},
        {"op": "set", "field": "conclusions", "value": ["a"] * 101},
        {"op": "set", "field": "conclusions", "value": ["a", TOO_LONG]},
    ],
)
def test_size_limits_reject_and_persist_nothing(case, change):
    c, _, url = case
    patch(case, 1, change, status=422)
    assert c.get(url).json()["report"]["version"] == 1


def test_values_at_the_limit_are_accepted(case):
    report = patch(
        case,
        1,
        {"op": "note", "field": "lvidd_note", "value": AT_LIMIT},
        {"op": "set", "field": "conclusions", "value": ["a"] * 100},
    )
    assert report["state"]["notes"]["lvidd_note"] == AT_LIMIT
