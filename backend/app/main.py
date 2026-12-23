import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import sessionmaker

from app.ai.factory import build_asr, build_extractor
from app.api.deps import current_user, require_doctor
from app.api.routes import admin, exports, extraction, health, me, reports, sessions, utterances
from app.auth.directory import build_directory
from app.auth.factory import build_verifier
from app.auth.gate import AccountGate
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging, install_request_logging
from app.domain.fields import load_registry
from app.storage.audio_store import build_audio_store
from app.storage.db import create_db_engine


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    verifier = build_verifier(settings)  # raises when auth0 is selected but not configured
    if settings.auth_provider == "disabled":
        logging.getLogger("app.auth").warning(
            "AUTH_PROVIDER=disabled: API requests are NOT authenticated (tests and local use only)"
        )
    engine = create_db_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        engine.dispose()

    app = FastAPI(
        title="AI Ultrasound Reporting Assistant", version=settings.app_version, lifespan=lifespan
    )
    app.state.settings = settings
    app.state.verifier = verifier
    app.state.engine = engine
    app.state.session_factory = sessionmaker(engine, expire_on_commit=False)
    app.state.account_gate = AccountGate(app.state.session_factory)
    app.state.directory = build_directory(settings)
    app.state.registry = load_registry()
    app.state.asr = build_asr(settings)
    app.state.extractor = build_extractor(settings)
    app.state.audio_store = build_audio_store(settings)
    install_request_logging(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    protected = [Depends(current_user)]
    doctors = [*protected, Depends(require_doctor)]
    app.include_router(health.router, prefix="/api")
    app.include_router(admin.router, prefix="/api", dependencies=protected)
    app.include_router(me.router, prefix="/api", dependencies=protected)
    app.include_router(reports.router, prefix="/api", dependencies=doctors)
    app.include_router(sessions.router, prefix="/api", dependencies=doctors)
    app.include_router(utterances.router, prefix="/api", dependencies=doctors)
    app.include_router(extraction.router, prefix="/api", dependencies=doctors)
    app.include_router(exports.router, prefix="/api", dependencies=doctors)
    return app
