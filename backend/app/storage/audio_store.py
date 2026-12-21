from pathlib import Path
from typing import Protocol

import boto3
from botocore.config import Config

from app.core.config import Settings

AUDIO_URL_TTL_SECONDS = 300
# Finalize holds the report row lock during the upload: fail fast instead of boto3's 60 s defaults.
S3_CLIENT_CONFIG = Config(connect_timeout=5, read_timeout=15, retries={"total_max_attempts": 2})


class AudioStore(Protocol):
    def put(self, key: str, data: bytes, content_type: str) -> None: ...

    def delete(self, key: str) -> None: ...

    def playback(self, key: str) -> Path | str: ...

    def read(self, key: str, limit: int) -> bytes: ...

    def download(self, key: str, filename: str) -> Path | str: ...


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

    def read(self, key: str, limit: int) -> bytes:
        with self.playback(key).open("rb") as stream:
            return _bounded(stream, limit)

    def playback(self, key: str) -> Path:
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError
        return path

    def download(self, key: str, filename: str) -> Path:
        # The route sets the attachment filename for local files.
        return self.playback(key)


class S3AudioStore:
    def __init__(self, bucket: str, region: str, client=None) -> None:
        self._bucket = bucket
        self._client = client or boto3.client("s3", region_name=region, config=S3_CLIENT_CONFIG)

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self._client.put_object(Bucket=self._bucket, Key=key, Body=data, ContentType=content_type)

    def delete(self, key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=key)

    def read(self, key: str, limit: int) -> bytes:
        from botocore.exceptions import ClientError

        try:
            body = self._client.get_object(Bucket=self._bucket, Key=key, Range=f"bytes=0-{limit}")[
                "Body"
            ]
        except ClientError as error:
            if error.response["Error"]["Code"] in ("NoSuchKey", "404"):
                raise FileNotFoundError from None
            raise
        try:
            return _bounded(body, limit)
        finally:
            body.close()

    def playback(self, key: str) -> str:
        return self._presign({"Key": key})

    def download(self, key: str, filename: str) -> str:
        return self._presign(
            {"Key": key, "ResponseContentDisposition": f'attachment; filename="{filename}"'}
        )

    def _presign(self, params: dict[str, str]) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self._bucket,
                "Key": params["Key"],
                "ResponseCacheControl": "private, no-store",
                **{k: v for k, v in params.items() if k != "Key"},
            },
            ExpiresIn=AUDIO_URL_TTL_SECONDS,
        )


def _bounded(stream, limit: int) -> bytes:
    data = stream.read(limit + 1)
    if not data or len(data) > limit:
        raise ValueError("invalid audio size")
    return data


def build_audio_store(settings: Settings) -> AudioStore:
    if settings.audio_store == "local":
        return LocalAudioStore(Path(settings.audio_local_dir))
    if not settings.aws_s3_bucket or not settings.aws_region:
        raise RuntimeError("AWS_S3_BUCKET and AWS_REGION are required for AUDIO_STORE=s3")
    return S3AudioStore(settings.aws_s3_bucket, settings.aws_region)
