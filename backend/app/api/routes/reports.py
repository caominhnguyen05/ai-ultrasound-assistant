import uuid

from fastapi import APIRouter

from app.api.deps import Db, Owner, RegistryDep
from app.api.schemas import ReportOut, ReportPatch
from app.services.report_edits import apply_changes
from app.storage.repositories import report_out

router = APIRouter()


@router.patch("/sessions/{session_id}/report")
def patch_report(
    session_id: uuid.UUID, patch: ReportPatch, db: Db, registry: RegistryDep, owner: Owner
) -> ReportOut:
    with db.begin():
        return report_out(apply_changes(db, session_id, patch, registry, owner_sub=owner))
