from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session, sessionmaker

from app.ai.asr.base import ASRProvider
from app.ai.extract.base import Extractor
from app.core.config import Settings
from app.domain.fields import Registry
from app.storage.audio_store import AudioStore


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as db:
        yield db


def get_registry(request: Request) -> Registry:
    return request.app.state.registry


Db = Annotated[Session, Depends(get_db)]
RegistryDep = Annotated[Registry, Depends(get_registry)]


def get_asr(request: Request) -> ASRProvider:
    return request.app.state.asr


def get_audio_store(request: Request) -> AudioStore:
    return request.app.state.audio_store


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


AsrDep = Annotated[ASRProvider, Depends(get_asr)]
AudioStoreDep = Annotated[AudioStore, Depends(get_audio_store)]
SettingsDep = Annotated[Settings, Depends(get_app_settings)]


def get_extractor(request: Request) -> Extractor:
    return request.app.state.extractor


def get_session_factory(request: Request) -> sessionmaker[Session]:
    return request.app.state.session_factory


ExtractorDep = Annotated[Extractor, Depends(get_extractor)]
FactoryDep = Annotated[sessionmaker[Session], Depends(get_session_factory)]
