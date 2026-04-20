"""Storage abstraction for local disk and Supabase Storage."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import anyio

from app.core.config import settings
from app.core.exceptions import ValidationError


@dataclass(slots=True)
class StoredFile:
    storage_provider: str
    storage_bucket: str | None
    file_path: str
    file_name: str | None
    file_size: int
    mime_type: str | None


def _safe_name(file_name: str | None) -> str:
    value = (file_name or "upload").strip().replace("\\", "_").replace("/", "_")
    return value or "upload"


class LocalStorage:
    def __init__(self, upload_dir: Path) -> None:
        self.upload_dir = upload_dir

    async def upload(
        self,
        *,
        user_id: int,
        category: str,
        file_name: str | None,
        content: bytes,
        mime_type: str | None,
    ) -> StoredFile:
        safe_name = _safe_name(file_name)
        object_path = self.upload_dir / f"{user_id}_{category}_{uuid4().hex}_{safe_name}"
        object_path.parent.mkdir(parents=True, exist_ok=True)
        await anyio.to_thread.run_sync(object_path.write_bytes, content)
        return StoredFile(
            storage_provider="local",
            storage_bucket=None,
            file_path=str(object_path),
            file_name=file_name,
            file_size=len(content),
            mime_type=mime_type,
        )


class SupabaseStorage:
    def __init__(self, *, url: str, secret_key: str, bucket: str) -> None:
        self.url = url
        self.secret_key = secret_key
        self.bucket = bucket
        self._client = None

    def _get_client(self):
        if self._client is None:
            try:
                from supabase import create_client
            except ImportError as exc:  # pragma: no cover
                raise ValidationError("Supabase client dependency is not installed") from exc
            self._client = create_client(self.url, self.secret_key)
        return self._client

    def _upload_sync(
        self,
        *,
        user_id: int,
        category: str,
        file_name: str | None,
        content: bytes,
        mime_type: str | None,
    ) -> StoredFile:
        safe_name = _safe_name(file_name)
        object_path = f"documents/{user_id}/{category}/{uuid4().hex}_{safe_name}"
        options = {"upsert": "false"}
        if mime_type:
            options["content-type"] = mime_type

        client = self._get_client()
        client.storage.from_(self.bucket).upload(
            path=object_path,
            file=BytesIO(content),
            file_options=options,
        )
        return StoredFile(
            storage_provider="supabase",
            storage_bucket=self.bucket,
            file_path=object_path,
            file_name=file_name,
            file_size=len(content),
            mime_type=mime_type,
        )

    async def upload(
        self,
        *,
        user_id: int,
        category: str,
        file_name: str | None,
        content: bytes,
        mime_type: str | None,
    ) -> StoredFile:
        return await anyio.to_thread.run_sync(
            self._upload_sync,
            user_id=user_id,
            category=category,
            file_name=file_name,
            content=content,
            mime_type=mime_type,
        )


def get_storage_backend() -> LocalStorage | SupabaseStorage:
    if settings.storage_backend == "supabase":
        if not settings.supabase_url or not settings.supabase_secret_key:
            raise ValidationError(
                "SUPABASE_URL and SUPABASE_SECRET_KEY must be set when STORAGE_BACKEND=supabase"
            )
        return SupabaseStorage(
            url=settings.supabase_url,
            secret_key=settings.supabase_secret_key,
            bucket=settings.supabase_storage_bucket,
        )
    return LocalStorage(settings.upload_dir)
