from pathlib import Path
from typing import Protocol

import boto3

from app.core.config import Settings

AUDIO_URL_TTL_SECONDS = 300


class AudioStore(Protocol):
    def put(self, key: str, data: bytes, content_type: str) -> None: ...

    def delete(self, key: str) -> None: ...

    def playback(self, key: str) -> Path | str: ...


class LocalAudioStore:
    def __init__(self, root: Path) -> None:
        self._root = Path(root).resolve()

    def _path(self, key: str) -> Path:
        path = (self._root / key).resolve()
        if not path.is_relative_to(self._root) or Path(key).is_absolute() or ":" in key:
            raise ValueError("unsafe audio key")
        return path

    def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def playback(self, key: str) -> Path:
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError
        return path


class S3AudioStore:
    def __init__(self, bucket: str, region: str, client=None) -> None:
        self._bucket = bucket
        self._client = client or boto3.client("s3", region_name=region)

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self._client.put_object(Bucket=self._bucket, Key=key, Body=data, ContentType=content_type)

    def delete(self, key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=key)

    def playback(self, key: str) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self._bucket,
                "Key": key,
                "ResponseCacheControl": "private, no-store",
            },
            ExpiresIn=AUDIO_URL_TTL_SECONDS,
        )


def build_audio_store(settings: Settings) -> AudioStore:
    if settings.audio_store == "local":
        return LocalAudioStore(Path(settings.audio_local_dir))
    if not settings.aws_s3_bucket or not settings.aws_region:
        raise RuntimeError("AWS_S3_BUCKET and AWS_REGION are required for AUDIO_STORE=s3")
    return S3AudioStore(settings.aws_s3_bucket, settings.aws_region)
