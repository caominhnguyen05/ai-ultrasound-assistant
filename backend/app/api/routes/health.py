from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.storage.db import check_database

router = APIRouter()


@router.get("/health")
def health(request: Request) -> JSONResponse:
    db_ok = check_database(request.app.state.engine)
    return JSONResponse(
        status_code=200 if db_ok else 503,
        content={
            "status": "ok" if db_ok else "degraded",
            "db": "ok" if db_ok else "error",
            "version": request.app.state.settings.app_version,
        },
    )
