import logging
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

request_logger = logging.getLogger("app.request")


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=level.upper(), format="%(asctime)s %(levelname)s %(name)s %(message)s"
    )
    logging.getLogger().setLevel(level.upper())
    # Uvicorn's access logger includes the query string. Use app.request instead.
    logging.getLogger("uvicorn.access").disabled = True
    # httpx logs whole request addresses at INFO; an Auth0 lookup has a doctor's email in it.
    for name in ("httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)


def install_request_logging(app: FastAPI) -> None:
    """Log method, path (no query string), status and duration only. Never bodies."""

    @app.middleware("http")
    async def _log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        start = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            duration_ms = (time.perf_counter() - start) * 1000
            request_logger.info(
                "%s %s %d %.1fms", request.method, request.url.path, status, duration_ms
            )
