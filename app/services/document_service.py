"""Document versioning and application mapping service."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.application import Application, ApplicationDocument
from app.models.document import Document, DocumentVersion

async def list_documents(session: AsyncSession, user_id: int) -> list[Document]:
    """List all documents for a user with latest version info."""
    result = await session.execute(
        select(Document)
        .options(
            selectinload(Document.versions),
            selectinload(Document.application_mappings)
            .selectinload(ApplicationDocument.application)
            .selectinload(Application.program),
        )
        .where(Document.user_id == user_id)
        .order_by(Document.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_document_with_versions(
    session: AsyncSession, document_id: int, user_id: int
) -> Document | None:
    """Get a document with all versions and application mappings."""
    result = await session.execute(
        select(Document)
        .options(
            selectinload(Document.versions),
            selectinload(Document.application_mappings),
        )
        .where(Document.id == document_id, Document.user_id == user_id)
    )
    return result.scalar_one_or_none()


def _next_version(versions: list[DocumentVersion]) -> int:
    return max((v.version_number for v in versions), default=0) + 1


async def create_document(
    session: AsyncSession,
    user_id: int,
    doc_type: str,
    file_path: str,
    file_name: str | None = None,
    file_size: int | None = None,
    label: str | None = None,
    storage_provider: str = "local",
    storage_bucket: str | None = None,
    mime_type: str | None = None,
) -> Document:
    """Create a new document with initial version."""
    doc = Document(user_id=user_id, doc_type=doc_type, label=label or doc_type.upper())
    session.add(doc)
    await session.flush()

    v = DocumentVersion(
        document_id=doc.id,
        version_number=1,
        storage_provider=storage_provider,
        storage_bucket=storage_bucket,
        file_path=file_path,
        file_name=file_name,
        file_size=file_size,
        mime_type=mime_type,
    )
    session.add(v)
    await session.refresh(doc)
    return doc


async def add_document_version(
    session: AsyncSession,
    document_id: int,
    user_id: int,
    file_path: str,
    file_name: str | None = None,
    file_size: int | None = None,
    notes: str | None = None,
    storage_provider: str = "local",
    storage_bucket: str | None = None,
    mime_type: str | None = None,
) -> DocumentVersion | None:
    """Add a new version to an existing document."""
    result = await session.execute(
        select(Document)
        .options(selectinload(Document.versions))
        .where(Document.id == document_id, Document.user_id == user_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        return None

    next_ver = _next_version(doc.versions)
    v = DocumentVersion(
        document_id=doc.id,
        version_number=next_ver,
        storage_provider=storage_provider,
        storage_bucket=storage_bucket,
        file_path=file_path,
        file_name=file_name,
        file_size=file_size,
        mime_type=mime_type,
        notes=notes,
    )
    session.add(v)
    await session.flush()
    await session.refresh(v)
    return v


async def map_document_to_application(
    session: AsyncSession,
    application_id: int,
    document_id: int,
    user_id: int,
    requirement_type: str | None = None,
    document_version_id: int | None = None,
) -> ApplicationDocument | None:
    """Map a document to an application (and optionally a specific version)."""
    app_result = await session.execute(
        select(Application).where(
            Application.id == application_id, Application.user_id == user_id
        )
    )
    if not app_result.scalar_one_or_none():
        return None

    doc_result = await session.execute(
        select(Document).where(Document.id == document_id, Document.user_id == user_id)
    )
    if not doc_result.scalar_one_or_none():
        return None

    mapping = ApplicationDocument(
        application_id=application_id,
        document_id=document_id,
        document_version_id=document_version_id,
        requirement_type=requirement_type,
    )
    session.add(mapping)
    await session.flush()
    await session.refresh(mapping)
    return mapping


async def delete_document_version(
    session: AsyncSession, document_id: int, version_id: int, user_id: int
) -> bool:
    """Delete a specific version of a document. Cannot delete the last version."""
    result = await session.execute(
        select(Document)
        .options(selectinload(Document.versions))
        .where(Document.id == document_id, Document.user_id == user_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        return False
    versions = doc.versions or []
    if len(versions) <= 1:
        return False  # Cannot delete the last version
    target = next((v for v in versions if v.id == version_id), None)
    if not target:
        return False
    # Clear any ApplicationDocument references to this version
    mappings_result = await session.execute(
        select(ApplicationDocument).where(
            ApplicationDocument.document_version_id == version_id
        )
    )
    for m in mappings_result.scalars().all():
        m.document_version_id = None
    await session.delete(target)
    return True


async def unmap_document_from_application(
    session: AsyncSession, mapping_id: int, user_id: int
) -> bool:
    """Remove a document mapping from an application."""
    result = await session.execute(
        select(ApplicationDocument)
        .join(Application)
        .where(ApplicationDocument.id == mapping_id, Application.user_id == user_id)
    )
    mapping = result.scalar_one_or_none()
    if mapping:
        await session.delete(mapping)
        return True
    return False


async def get_application_documents(
    session: AsyncSession, application_id: int, user_id: int
) -> list[ApplicationDocument]:
    """Get all document mappings for an application."""
    result = await session.execute(
        select(ApplicationDocument)
        .join(Application, ApplicationDocument.application_id == Application.id)
        .options(
            selectinload(ApplicationDocument.document).selectinload(Document.versions),
            selectinload(ApplicationDocument.document_version),
        )
        .where(
            ApplicationDocument.application_id == application_id,
            Application.user_id == user_id,
        )
    )
    return list(result.scalars().all())
