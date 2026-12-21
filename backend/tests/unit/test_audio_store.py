from unittest.mock import Mock

import boto3
import pytest
from botocore.stub import Stubber

from app.storage.audio_store import LocalAudioStore, S3AudioStore


def test_local_put_and_delete(tmp_path):
    store = LocalAudioStore(tmp_path)
    store.put("sessions/a/utterances/b.webm", b"abc", "audio/webm")
    assert (tmp_path / "sessions/a/utterances/b.webm").read_bytes() == b"abc"
    store.delete("sessions/a/utterances/b.webm")
    assert not (tmp_path / "sessions/a/utterances/b.webm").exists()
    store.delete("missing.webm")  # no error


@pytest.mark.parametrize("key", ["../x.webm", "/abs/x.webm", "a/../../x", "C:/x.webm"])
def test_local_rejects_unsafe_keys(tmp_path, key):
    with pytest.raises(ValueError):
        LocalAudioStore(tmp_path).put(key, b"x", "audio/webm")


def test_s3_put_and_delete():
    client = boto3.client(
        "s3", region_name="ap-southeast-2", aws_access_key_id="x", aws_secret_access_key="y"
    )
    with Stubber(client) as stub:
        stub.add_response(
            "put_object",
            {},
            {"Bucket": "b", "Key": "k.webm", "Body": b"abc", "ContentType": "audio/webm"},
        )
        stub.add_response("delete_object", {}, {"Bucket": "b", "Key": "k.webm"})
        store = S3AudioStore("b", "ap-southeast-2", client=client)
        store.put("k.webm", b"abc", "audio/webm")
        store.delete("k.webm")
        stub.assert_no_pending_responses()


def test_s3_playback_signs_a_short_lived_get():
    client = Mock()
    client.generate_presigned_url.return_value = "https://example.test/presigned"
    store = S3AudioStore("b", "ap-southeast-2", client=client)

    assert store.playback("k.webm") == "https://example.test/presigned"
    client.generate_presigned_url.assert_called_once_with(
        "get_object",
        Params={"Bucket": "b", "Key": "k.webm", "ResponseCacheControl": "private, no-store"},
        ExpiresIn=300,
    )


def test_s3_download_signs_an_attachment():
    client = Mock()
    client.generate_presigned_url.return_value = "https://example.test/presigned"
    store = S3AudioStore("b", "ap-southeast-2", client=client)

    assert store.download("k.docx", "a.docx") == "https://example.test/presigned"
    client.generate_presigned_url.assert_called_once_with(
        "get_object",
        Params={
            "Bucket": "b",
            "Key": "k.docx",
            "ResponseCacheControl": "private, no-store",
            "ResponseContentDisposition": 'attachment; filename="a.docx"',
        },
        ExpiresIn=300,
    )


def test_local_download_returns_the_file(tmp_path):
    store = LocalAudioStore(tmp_path)
    store.put("sessions/a/exports/b.docx", b"doc", "application/octet-stream")
    assert store.download("sessions/a/exports/b.docx", "x.docx").read_bytes() == b"doc"
    with pytest.raises(FileNotFoundError):
        store.download("sessions/a/exports/missing.docx", "x.docx")


def test_s3_client_uses_short_timeouts():
    config = S3AudioStore("b", "ap-southeast-2")._client.meta.config
    assert (config.connect_timeout, config.read_timeout) == (5, 15)
    assert config.retries["total_max_attempts"] == 2
