import uuid
from io import BytesIO
from zipfile import ZipFile

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.ai.extract.mock import MockExtractor
from app.export.docx_renderer import ExportError
from app.storage.audio_store import LocalAudioStore

BODY = {"patient_name": "Synthetic", "patient_code": "QA-S4-001", "synthetic_confirmed": True}
EF = {"op": "set", "field": "lvef", "value": 60, "unit": "%"}


@pytest.fixture
def case(db_client, db_app, tmp_path):
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    db_app.state.asr = MockASR(["EF 62%", "EF 55%", "LVIDd 48 mm"])
    sid = db_client.post("/api/sessions", json=BODY).json()["id"]
    return db_client, db_app.state, f"/api/sessions/{sid}", tmp_path


def upload(case, seq=1):
    c, _, url, _ = case
    r = c.post(
        url + "/utterances", data={"seq": seq}, files={"audio": ("r.webm", b"sample", "audio/webm")}
    )
    assert r.status_code == 201
    return r.json()


def extract(case):
    c, _, url, _ = case
    r = c.post(url + "/extract")
    assert r.status_code == 200
    return r.json()["report"]


def patch(case, version, *changes):
    c, _, url, _ = case
    r = c.patch(url + "/report", json={"expected_version": version, "changes": changes})
    assert r.status_code == 200, r.text
    return r.json()


def finalize(case, version, acknowledged=True):
    c, _, url, _ = case
    return c.post(
        url + "/finalize",
        json={"expected_version": version, "blank_fields_acknowledged": acknowledged},
    )


def export_rows(case):
    _, app, url, _ = case
    sid = uuid.UUID(url.rsplit("/", 1)[1])
    with app.engine.begin() as conn:
        return conn.execute(
            text("SELECT id, version, snapshot, file_key FROM exports WHERE session_id=:s"),
            {"s": sid},
        ).all()


def report(case):
    c, _, url, _ = case
    return c.get(url).json()["report"]


def exported_version(case):
    _, app, url, _ = case
    with app.engine.begin() as conn:
        return conn.execute(
            text("SELECT exported_version FROM reports WHERE session_id=:s"),
            {"s": uuid.UUID(url.rsplit("/", 1)[1])},
        ).scalar()


def stored_document(case, file_key):
    _, _, _, root = case
    with ZipFile(BytesIO((root / file_key).read_bytes())) as package:
        return package.read("word/document.xml").decode()


def ready(case):
    """One dictated utterance, extracted: version 2."""
    upload(case)
    return extract(case)["version"]


def test_finalize_creates_one_export(case):
    version = ready(case)
    r = finalize(case, version)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["export"]["version"] == version
    assert body["export"]["filename"].startswith("phieu-sieu-am-tim_QA-S4-001_")
    assert body["report"]["version"] == version
    rows = export_rows(case)
    assert len(rows) == 1 and rows[0].version == version
    assert str(rows[0].id) == body["export"]["id"]
    assert rows[0].snapshot == report(case)["state"]
    assert rows[0].file_key == f"sessions/{case[2].rsplit('/', 1)[1]}/exports/{rows[0].id}.docx"
    assert ">62<" in stored_document(case, rows[0].file_key)
    assert exported_version(case) == version


def make_conflict(case):
    version = ready(case)
    patch(case, version, EF)
    upload(case, 2)
    return extract(case)["version"]


def make_pending(case):
    _, app, url, _ = case
    upload(case)
    version = extract(case)["version"]
    with app.engine.begin() as conn:
        conn.execute(
            text("UPDATE utterances SET asr_status='pending' WHERE session_id=:s"),
            {"s": uuid.UUID(url.rsplit("/", 1)[1])},
        )
    return version


def make_unextracted(case):
    version = ready(case)
    upload(case, 2)
    return version


@pytest.mark.parametrize(
    ("setup", "ack", "status", "code"),
    [
        (lambda case: ready(case) - 1, True, 409, "stale_version"),
        (make_conflict, True, 409, "conflict_unresolved"),
        (make_pending, True, 409, "utterances_not_ready"),
        (make_unextracted, True, 409, "report_out_of_sync"),
        (ready, False, 422, "blank_fields_not_acknowledged"),
    ],
)
def test_each_precondition_blocks(case, setup, ack, status, code):
    version = setup(case)
    r = finalize(case, version, ack)
    assert (r.status_code, r.json()["code"]) == (status, code)
    assert export_rows(case) == [] and exported_version(case) is None


def test_no_blanks_needs_no_acknowledgement(case, db_app):
    version = ready(case)
    current = report(case)["state"]["fields"]
    changes = [
        {"op": "set", "field": d.key, "value": ["Kết luận tổng hợp"]}
        if d.type == "list"
        else {"op": "not_assessed", "field": d.key}
        for d in db_app.state.registry.all()
        if current[d.key]["status"] == "unrecorded"
    ]
    version = patch(case, version, *changes)["version"]
    assert finalize(case, version, False).status_code == 200


def test_utterance_readiness_cases(case):
    c, app, url, _ = case
    # Failed ASR on an included utterance blocks.
    version = ready(case)
    app.asr = MockASR(fail=True)
    failed = upload(case, 2)
    assert finalize(case, version).json()["code"] == "utterances_not_ready"
    # Excluded, it no longer blocks; neither does a no-speech utterance (auto-excluded).
    version = c.patch(
        url + "/utterances/" + failed["id"], json={"expected_version": version, "included": False}
    ).json()["report"]["version"]
    app.asr = MockASR([""])
    assert upload(case, 3)["included"] is False
    assert finalize(case, version).status_code == 200
    # ASR done but extraction failed: the report does not reflect it.
    app.asr = MockASR(["LVIDd 48 mm"])
    app.extractor = MockExtractor(fail_kind="provider")
    upload(case, 4)
    c.post(url + "/extract")
    assert finalize(case, report(case)["version"]).json()["code"] == "report_out_of_sync"
    # An expired retry lease counts as failed.
    app.extractor = MockExtractor()
    extract(case)
    with app.engine.begin() as conn:
        conn.execute(
            text("""UPDATE utterances SET asr_status='pending',
            asr_meta=jsonb_build_object('retry_until',0) WHERE seq=4 AND session_id=:s"""),
            {"s": uuid.UUID(url.rsplit("/", 1)[1])},
        )
    assert finalize(case, report(case)["version"]).json()["code"] == "utterances_not_ready"


def test_repeat_finalize_returns_the_same_export(case):
    version = ready(case)
    first = finalize(case, version).json()["export"]
    second = finalize(case, version)
    assert second.status_code == 200 and second.json()["export"] == first
    assert len(export_rows(case)) == 1


def test_storage_failure_leaves_nothing(case):
    _, app, _, root = case
    version = ready(case)
    working = app.audio_store

    class Broken(LocalAudioStore):
        def put(self, key, data, content_type):
            raise OSError("down")

    app.audio_store = Broken(root)
    r = finalize(case, version)
    assert (r.status_code, r.json()["code"]) == (502, "export_storage_failed")
    assert export_rows(case) == [] and exported_version(case) is None
    assert not (root / "sessions").joinpath(case[2].rsplit("/", 1)[1], "exports").exists()
    app.audio_store = working
    assert finalize(case, version).status_code == 200


def test_render_failure_is_reported(case, monkeypatch):
    version = ready(case)

    def broken(*args, **kwargs):
        raise ExportError("bad")

    monkeypatch.setattr("app.services.finalize.render_docx", broken)
    r = finalize(case, version)
    assert (r.status_code, r.json()["code"]) == (500, "export_render_failed")
    assert export_rows(case) == [] and exported_version(case) is None


def test_warnings_do_not_block(case):
    version = ready(case)
    saved = patch(case, version, {**EF, "value": 150})
    assert "range" in saved["state"]["fields"]["lvef"]["warnings"]
    assert finalize(case, saved["version"]).status_code == 200


def test_unknown_session_is_not_found(case):
    c, *_ = case
    r = c.post(
        f"/api/sessions/{uuid.uuid4()}/finalize",
        json={"expected_version": 1, "blank_fields_acknowledged": True},
    )
    assert (r.status_code, r.json()["code"]) == (404, "session_not_found")


def download(case, export_id, session_url=None):
    c, _, url, _ = case
    return c.get((session_url or url) + "/exports/" + export_id)


def test_download_returns_the_stored_file(case):
    _, _, _, root = case
    version = ready(case)
    export = finalize(case, version).json()["export"]
    r = download(case, export["id"])
    assert r.status_code == 200
    assert r.content == (root / export_rows(case)[0].file_key).read_bytes()
    assert r.headers["content-disposition"] == f'attachment; filename="{export["filename"]}"'
    assert export["filename"].endswith(f"_v{version}.docx")
    assert r.headers["cache-control"] == "private, no-store"


def test_edit_after_export_keeps_old_export(case):
    c, _, url, _ = case
    version = ready(case)
    first = finalize(case, version).json()["export"]
    before = download(case, first["id"]).content
    edited = patch(
        case, version, EF, {"op": "patient", "field": "patient_name", "value": "Synthetic B"}
    )
    detail = c.get(url).json()
    assert detail["report"]["exported_version"] == version < edited["version"]
    second = finalize(case, edited["version"]).json()["export"]
    assert second["id"] != first["id"]
    assert download(case, first["id"]).content == before
    rows = {str(r.id): r for r in export_rows(case)}
    assert rows[first["id"]].snapshot["fields"]["lvef"]["value"] == 62
    assert rows[first["id"]].snapshot["section_i"]["patient_name"] == "Synthetic"
    assert rows[second["id"]].snapshot["fields"]["lvef"]["value"] == 60
    listed = c.get(url).json()["exports"]
    assert [e["id"] for e in listed] == [second["id"], first["id"]]
    assert c.get(url).json()["report"]["exported_version"] == edited["version"]


def test_export_of_other_session_is_not_found(case):
    c, *_ = case
    export = finalize(case, ready(case)).json()["export"]
    other = "/api/sessions/" + c.post("/api/sessions", json=BODY).json()["id"]
    for r in (download(case, export["id"], other), download(case, str(uuid.uuid4()))):
        assert (r.status_code, r.json()["code"]) == (404, "export_not_found")


def test_missing_stored_file_is_not_found(case):
    _, _, _, root = case
    export = finalize(case, ready(case)).json()["export"]
    (root / export_rows(case)[0].file_key).unlink()
    r = download(case, export["id"])
    assert (r.status_code, r.json()["code"]) == (404, "export_not_found")


def test_snapshot_does_not_share_the_report_state(case, monkeypatch):
    """Changing the report state in place before the flush must not change the export."""
    import app.services.finalize as service

    locked = {}
    real_lock, real_render = service.repo.lock_report, service.render_docx

    def lock(*args, **kwargs):
        locked["row"] = real_lock(*args, **kwargs)
        return locked["row"]

    def render(*args, **kwargs):
        locked["row"].state["fields"]["lvef"]["value"] = 1
        return real_render(*args, **kwargs)

    monkeypatch.setattr(service.repo, "lock_report", lock)
    monkeypatch.setattr(service, "render_docx", render)
    finalize(case, ready(case))
    assert export_rows(case)[0].snapshot["fields"]["lvef"]["value"] == 62
