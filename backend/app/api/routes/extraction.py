import uuid

from fastapi import APIRouter

from app.api.deps import ExtractorDep, FactoryDep, RegistryDep
from app.api.schemas import ExtractResponse
from app.services.extraction import run_extraction

router = APIRouter()


@router.post("/sessions/{session_id}/extract", response_model=ExtractResponse)
def extract(
    session_id: uuid.UUID, factory: FactoryDep, extractor: ExtractorDep, registry: RegistryDep
) -> ExtractResponse:
    return run_extraction(factory, extractor, registry, session_id)
