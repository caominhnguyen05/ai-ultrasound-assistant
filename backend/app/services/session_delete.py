"""Delete a session with everything it owns: storage objects first, then rows (D58, D86)."""

import logging
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.storage import repositories as repo
from app.storage.audio_store import AudioStore
from app.storage.models import ExportRow, UtteranceRow

logger = logging.getLogger("app.session_delete")


def delete_session(
    db: Session, store: AudioStore, session_id: uuid.UUID, *, owner_sub: str
) -> None:
    """Delete every audio and export object, then the session row (the database cascade removes
    utterances, report, extraction runs and exports). A failed object delete removes no row: the
    caller can retry, because deleting a missing object is not an error."""
    repo.lock_report(db, session_id, owner_sub=owner_sub)
    keys = [
        *db.scalars(select(UtteranceRow.audio_key).where(UtteranceRow.session_id == session_id)),
        *db.scalars(select(ExportRow.file_key).where(ExportRow.session_id == session_id)),
    ]
    for key in keys:
        try:
            store.delete(key)
        except Exception:
            logger.error("session delete session=%s outcome=storage_failed", session_id)
            raise AppError(
                "delete_storage_failed",
                "Không xóa được tệp ghi âm hoặc tệp xuất. Vui lòng thử lại.",
                502,
            ) from None
    db.delete(repo.get_session_row(db, session_id, owner_sub=owner_sub))
    logger.info("session delete session=%s objects=%d outcome=deleted", session_id, len(keys))
