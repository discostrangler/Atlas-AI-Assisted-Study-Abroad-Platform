"""Routes for Track Application: applications, timeline, documents."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import DEMO_USER_ID
from app.db import get_db
from app.main import (
    APP_NAME,
    APP_TAGLINE,
    PAGES,
    build_nav,
    templates,
)
from app.services.application_service import (
    create_application,
    get_application,
    list_applications,
    list_programs,
    toggle_task,
    update_application_status,
    update_milestone_status,
)
from app.services.document_service import (
    add_document_version,
    create_document,
    get_application_documents,
    get_document_with_versions,
    list_documents,
    map_document_to_application,
    unmap_document_from_application,
)

router = APIRouter()

# Upload directory (create if missing)
UPLOAD_DIR = Path("uploads").resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _user_id(_request: Request) -> int:
    """Return current user ID. Replace with real auth (Kanthimathi) later."""
    return DEMO_USER_ID


# ---- Page routes (server-rendered) ----

@router.get("/tabs/applications", response_class=HTMLResponse)
async def applications_page(
    request: Request,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Applications list with status tracking."""
    applications = await list_applications(session, user_id)
    programs = await list_programs(session)
    page = PAGES["applications"]
    nav = build_nav()
    return templates.TemplateResponse(
        request,
        "applications.html",
        {
            "app_name": APP_NAME,
            "app_tagline": APP_TAGLINE,
            "page": page,
            "page_slug": "applications",
            "nav": nav,
            "applications": applications,
            "programs": programs,
        },
    )


@router.get("/tabs/timeline", response_class=HTMLResponse)
async def timeline_page(
    request: Request,
    app: int | None = None,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Timeline with milestones and tasks for an application."""
    applications = await list_applications(session, user_id)
    selected_app = None
    if app:
        selected_app = await get_application(session, app, user_id)
        if not selected_app:
            raise HTTPException(404, "Application not found")
    page = PAGES["timeline"]
    nav = build_nav()
    return templates.TemplateResponse(
        request,
        "timeline.html",
        {
            "app_name": APP_NAME,
            "app_tagline": APP_TAGLINE,
            "page": page,
            "page_slug": "timeline",
            "nav": nav,
            "applications": applications,
            "selected_application": selected_app,
        },
    )


@router.get("/tabs/documents", response_class=HTMLResponse)
async def documents_page(
    request: Request,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Documents with version history and application mapping."""
    documents = await list_documents(session, user_id)
    applications = await list_applications(session, user_id)
    page = PAGES["documents"]
    nav = build_nav()
    return templates.TemplateResponse(
        request,
        "documents.html",
        {
            "app_name": APP_NAME,
            "app_tagline": APP_TAGLINE,
            "page": page,
            "page_slug": "documents",
            "nav": nav,
            "documents": documents,
            "applications": applications,
        },
    )


@router.get("/applications/{app_id}/documents", response_class=HTMLResponse)
async def application_documents_fragment(
    request: Request,
    app_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Fragment: document mappings for an application."""
    app = await get_application(session, app_id, user_id)
    if not app:
        raise HTTPException(404, "Application not found")
    mappings = await get_application_documents(session, app_id, user_id)
    return templates.TemplateResponse(
        request,
        "partials/app_documents.html",
        {"application": app, "mappings": mappings},
    )


# ---- Request models ----

class CreateApplicationBody(BaseModel):
    program_id: int


class UpdateStatusBody(BaseModel):
    status: str


class MapDocumentBody(BaseModel):
    document_id: int
    requirement_type: str | None = None


# ---- API routes (JSON) ----

@router.post("/api/applications")
async def api_create_application(
    body: CreateApplicationBody,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Create a new application from a program."""
    app = await create_application(session, user_id, body.program_id)
    return {"id": app.id, "status": app.status.value}


@router.patch("/api/applications/{app_id}/status")
async def api_update_status(
    app_id: int,
    body: UpdateStatusBody,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Update application status."""
    from app.models.application import ApplicationStatus

    try:
        st = ApplicationStatus(body.status)
    except ValueError:
        raise HTTPException(400, f"Invalid status: {body.status}")
    app = await update_application_status(session, app_id, user_id, st)
    if not app:
        raise HTTPException(404, "Application not found")
    return {"id": app.id, "status": app.status.value}


@router.patch("/api/milestones/{milestone_id}/status")
async def api_update_milestone_status(
    milestone_id: int,
    body: UpdateStatusBody,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Update milestone status."""
    from app.models.milestone import MilestoneStatus

    try:
        st = MilestoneStatus(body.status)
    except ValueError:
        raise HTTPException(400, f"Invalid status: {body.status}")
    m = await update_milestone_status(session, milestone_id, user_id, st)
    if not m:
        raise HTTPException(404, "Milestone not found")
    return {"id": m.id, "status": m.status.value}


@router.post("/api/tasks/{task_id}/toggle")
async def api_toggle_task(
    task_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Toggle task completion."""
    t = await toggle_task(session, task_id, user_id)
    if not t:
        raise HTTPException(404, "Task not found")
    return {"id": t.id, "completed": t.completed}


@router.post("/api/documents")
async def api_create_document(
    doc_type: str = Form(...),
    file: UploadFile = ...,
    label: str | None = Form(None),
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Create document with initial version (file upload)."""
    safe_type = doc_type.lower().strip() or "other"
    safe_name = file.filename or "upload"
    path = UPLOAD_DIR / f"{user_id}_{safe_type}_{safe_name}"
    path.parent.mkdir(parents=True, exist_ok=True)
    content = await file.read()
    path.write_bytes(content)
    doc = await create_document(
        session,
        user_id,
        safe_type,
        str(path),
        file.filename,
        len(content),
        label,
    )
    return {"id": doc.id, "doc_type": doc.doc_type}


@router.post("/api/documents/{doc_id}/versions")
async def api_add_version(
    doc_id: int,
    file: UploadFile = ...,
    notes: str | None = Form(None),
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Add a new version to a document."""
    doc = await get_document_with_versions(session, doc_id, user_id)
    if not doc:
        raise HTTPException(404, "Document not found")
    safe_name = file.filename or f"v{len(doc.versions)+1}"
    path = UPLOAD_DIR / f"{user_id}_{doc.doc_type}_v{len(doc.versions)+1}_{safe_name}"
    path.parent.mkdir(parents=True, exist_ok=True)
    content = await file.read()
    path.write_bytes(content)
    v = await add_document_version(
        session, doc_id, user_id, str(path), file.filename, len(content), notes
    )
    return {"id": v.id, "version_number": v.version_number}


@router.post("/api/applications/{app_id}/documents")
async def api_map_document(
    app_id: int,
    body: MapDocumentBody,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Map a document to an application."""
    m = await map_document_to_application(
        session, app_id, body.document_id, user_id, body.requirement_type
    )
    if not m:
        raise HTTPException(400, "Invalid application or document")
    return {"id": m.id}


@router.delete("/api/applications/{app_id}/documents/{mapping_id}")
async def api_unmap_document(
    app_id: int,
    mapping_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(_user_id),
):
    """Remove document mapping from application."""
    ok = await unmap_document_from_application(session, mapping_id, user_id)
    if not ok:
        raise HTTPException(404, "Mapping not found")
    return {"ok": True}
