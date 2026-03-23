"""Structured logging configuration."""

from __future__ import annotations

import logging
import sys
from typing import Any

from app.core.config import settings


def setup_logging(level: str | int = "INFO") -> None:
    """Configure application logging."""
    log_level = (
        getattr(logging, level.upper(), logging.INFO)
        if isinstance(level, str)
        else level
    )

    logging.basicConfig(
        level=log_level,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        stream=sys.stdout,
        force=True,
    )
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)


def get_logger(name: str) -> logging.Logger:
    """Get a logger instance."""
    return logging.getLogger(name)


def log_request(
    logger: logging.Logger,
    method: str,
    path: str,
    status_code: int,
    duration_ms: float,
    **extra: Any,
) -> None:
    """Log HTTP request with structured fields."""
    logger.info(
        "%s %s %d %.2fms",
        method,
        path,
        status_code,
        duration_ms,
        extra={
            **extra,
            "http_method": method,
            "http_path": path,
            "http_status": status_code,
        },
    )
