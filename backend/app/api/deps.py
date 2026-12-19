from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.domain.fields import Registry


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as db:
        yield db


def get_registry(request: Request) -> Registry:
    return request.app.state.registry


Db = Annotated[Session, Depends(get_db)]
RegistryDep = Annotated[Registry, Depends(get_registry)]
