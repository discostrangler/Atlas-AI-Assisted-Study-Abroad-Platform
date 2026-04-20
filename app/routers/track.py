"""Routes for Track Application: applications, timeline, documents."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Form, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.application import ApplicationCreate, ApplicationStatusUpdate
from app.schemas.document import DocumentMap

from app.api.deps import get_current_user_id
from app.core.config import settings
from app.core.exceptions import NotFoundError, ValidationError
from app.db import get_db
from app.main import (
    APP_NAME,
    APP_TAGLINE,
    PAGES,
    build_nav,
    templates,
)
from app.storage import get_storage_backend
from app.services.application_service import (
    add_to_shortlist,
    create_application,
    get_application,
    list_applications,
    list_programs,
    list_programs_for_new_application,
    list_programs_not_in_shortlist,
    list_shortlisted_programs,
    remove_from_shortlist,
    toggle_task,
    update_application_status,
)
from app.services.document_service import (
    add_document_version,
    create_document,
    delete_document_version,
    get_application_documents,
    get_document_with_versions,
    list_documents,
    map_document_to_application,
    unmap_document_from_application,
)

router = APIRouter()


# ---- Page routes (server-rendered) ----


@router.get("/tabs/shortlist")
async def shortlist_redirect():
    """Shortlist is now inside Applications page."""
    return RedirectResponse(url="/tabs/applications", status_code=302)


@router.get("/tabs/discovery", response_class=HTMLResponse)
async def discovery_page(
    request: Request,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Discovery page: browse programs and add to shortlist."""
    programs = await list_programs(session)
    shortlisted = await list_shortlisted_programs(session, user_id)
    shortlisted_ids = {p.id for p in shortlisted}
    page = PAGES["discovery"]
    nav = build_nav()
    return templates.TemplateResponse(
        request,
        "discovery.html",
        {
            "app_name": APP_NAME,
            "app_tagline": APP_TAGLINE,
            "page": page,
            "page_slug": "discovery",
            "nav": nav,
            "programs": programs,
            "shortlisted_ids": shortlisted_ids,
        },
    )


@router.get("/tabs/applications", response_class=HTMLResponse)
async def applications_page(
    request: Request,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Applications page: shortlist (not started) + applications (started)."""
    applications = await list_applications(session, user_id)
    shortlisted = await list_programs_for_new_application(session, user_id)
    available_to_add = await list_programs_not_in_shortlist(session, user_id)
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
            "shortlisted": shortlisted,
            "available_to_add": available_to_add,
        },
    )


@router.get("/tabs/timeline", response_class=HTMLResponse)
async def timeline_page(
    request: Request,
    app: int | None = None,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Timeline with milestones and tasks for an application."""
    applications = await list_applications(session, user_id)
    selected_app = None
    if app:
        selected_app = await get_application(session, app, user_id)
        if not selected_app:
            raise NotFoundError("Application", app)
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
    user_id: int = Depends(get_current_user_id),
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
    user_id: int = Depends(get_current_user_id),
):
    """Fragment: document mappings for an application."""
    app = await get_application(session, app_id, user_id)
    if not app:
        raise NotFoundError("Application", app_id)
    mappings = await get_application_documents(session, app_id, user_id)
    return templates.TemplateResponse(
        request,
        "partials/app_documents.html",
        {"application": app, "mappings": mappings},
    )


# ---- API routes (JSON) ----


@router.get("/api/timeline/overview")
async def api_timeline_overview(
    app: int | None = None,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """JSON overview for React Timeline page: applications list and optionally selected app with milestones/tasks."""
    applications = await list_applications(session, user_id)
    apps_json = [
        {
            "id": a.id,
            "status": a.status.value,
            "program": {
                "id": a.program.id,
                "name": a.program.name,
                "university": a.program.university,
                "country": a.program.country,
            },
        }
        for a in applications
    ]
    selected = None
    if app:
        sel = await get_application(session, app, user_id)
        if sel:
            selected = {
                "id": sel.id,
                "status": sel.status.value,
                "program": {
                    "id": sel.program.id,
                    "name": sel.program.name,
                    "university": sel.program.university,
                    "country": sel.program.country,
                },
                "milestones": [
                    {
                        "id": m.id,
                        "name": m.name,
                        "status": m.status.value,
                        "tasks": [
                            {"id": t.id, "name": t.name, "completed": t.completed}
                            for t in sorted(m.tasks, key=lambda x: x.order)
                        ],
                    }
                    for m in sorted(sel.milestones, key=lambda x: x.order)
                ],
            }
    return {"applications": apps_json, "selected_application": selected}


@router.get("/api/applications/{app_id}/documents")
async def api_application_documents(
    app_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Documents for a specific application. Each application has its own documents."""
    app = await get_application(session, app_id, user_id)
    if not app:
        raise NotFoundError("Application", app_id)
    mappings = await get_application_documents(session, app_id, user_id)
    docs_json = []
    for m in mappings:
        doc = m.document
        if not doc:
            continue
        versions = sorted(
            [
                {
                    "id": v.id,
                    "version_number": v.version_number,
                    "file_name": v.file_name,
                    "file_size": v.file_size,
                    "created_at": v.created_at.isoformat() if v.created_at else None,
                }
                for v in (doc.versions or [])
            ],
            key=lambda x: x["version_number"],
            reverse=True,
        )
        docs_json.append(
            {
                "id": doc.id,
                "mapping_id": m.id,
                "doc_type": doc.doc_type,
                "label": doc.label,
                "requirement_type": m.requirement_type or None,
                "versions": versions,
            }
        )
    return {
        "application": {
            "id": app.id,
            "program": {"name": app.program.name, "university": app.program.university},
        },
        "documents": docs_json,
    }


@router.post("/api/applications/{app_id}/documents/upload")
async def api_upload_document_to_application(
    app_id: int,
    doc_type: str = Form(...),
    file: UploadFile = ...,
    requirement_type: str | None = Form(None),
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Create a document and map it to this application in one step."""
    app = await get_application(session, app_id, user_id)
    if not app:
        raise NotFoundError("Application", app_id)
    safe_type = doc_type.lower().strip() or "other"
    content = await file.read()
    stored = await get_storage_backend().upload(
        user_id=user_id,
        category=safe_type,
        file_name=file.filename,
        content=content,
        mime_type=file.content_type,
    )
    doc = await create_document(
        session,
        user_id,
        safe_type,
        stored.file_path,
        stored.file_name,
        stored.file_size,
        None,
        stored.storage_provider,
        stored.storage_bucket,
        stored.mime_type,
    )
    m = await map_document_to_application(
        session, app_id, doc.id, user_id, requirement_type or None
    )
    if not m:
        raise ValidationError("Failed to map document to application")
    return {"id": doc.id, "mapping_id": m.id, "doc_type": doc.doc_type}


@router.get("/api/applications/overview")
async def api_applications_overview(
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """JSON overview for React Applications page: shortlisted, available_to_add, applications."""
    shortlisted = await list_programs_for_new_application(session, user_id)
    available_to_add = await list_programs_not_in_shortlist(session, user_id)
    applications = await list_applications(session, user_id)
    return {
        "shortlisted": [
            {
                "id": p.id,
                "name": p.name,
                "university": p.university,
                "country": p.country,
            }
            for p in shortlisted
        ],
        "available_to_add": [
            {
                "id": p.id,
                "name": p.name,
                "university": p.university,
                "country": p.country,
            }
            for p in available_to_add
        ],
        "applications": [
            {
                "id": a.id,
                "status": a.status.value,
                "program": {
                    "id": a.program.id,
                    "name": a.program.name,
                    "university": a.program.university,
                    "country": a.program.country,
                },
            }
            for a in applications
        ],
    }


@router.post("/api/shortlist")
async def api_add_shortlist(
    body: ApplicationCreate,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Add program to shortlist."""
    ok = await add_to_shortlist(session, user_id, body.program_id)
    if not ok:
        raise ValidationError("Already in shortlist")
    return {"ok": True}


@router.delete("/api/shortlist/{program_id}")
async def api_remove_shortlist(
    program_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Remove program from shortlist."""
    ok = await remove_from_shortlist(session, user_id, program_id)
    if not ok:
        raise NotFoundError("Shortlist entry", program_id)
    return {"ok": True}


@router.post("/api/applications")
async def api_create_application(
    body: ApplicationCreate,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Create a new application from a program."""
    app = await create_application(session, user_id, body.program_id)
    return {"id": app.id, "status": app.status.value}


@router.patch("/api/applications/{app_id}/status")
async def api_update_status(
    app_id: int,
    body: ApplicationStatusUpdate,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Update application status."""
    from app.models.application import ApplicationStatus

    app = await update_application_status(
        session, app_id, user_id, ApplicationStatus(body.status.value)
    )
    if not app:
        raise NotFoundError("Application", app_id)
    return {"id": app.id, "status": app.status.value}


@router.post("/api/tasks/{task_id}/toggle")
async def api_toggle_task(
    task_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Toggle task completion."""
    t = await toggle_task(session, task_id, user_id)
    if not t:
        raise NotFoundError("Task", task_id)
    # Milestone status is auto-derived; include for UI update
    m = t.milestone
    return {
        "id": t.id,
        "completed": t.completed,
        "milestone_id": m.id if m else t.milestone_id,
        "milestone_status": m.status.value if m else "pending",
    }


@router.post("/api/documents")
async def api_create_document(
    doc_type: str = Form(...),
    file: UploadFile = ...,
    label: str | None = Form(None),
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Create document with initial version (file upload)."""
    safe_type = doc_type.lower().strip() or "other"
    content = await file.read()
    stored = await get_storage_backend().upload(
        user_id=user_id,
        category=safe_type,
        file_name=file.filename,
        content=content,
        mime_type=file.content_type,
    )
    doc = await create_document(
        session,
        user_id,
        safe_type,
        stored.file_path,
        stored.file_name,
        stored.file_size,
        label,
        stored.storage_provider,
        stored.storage_bucket,
        stored.mime_type,
    )
    return {"id": doc.id, "doc_type": doc.doc_type}


@router.post("/api/documents/{doc_id}/versions")
async def api_add_version(
    doc_id: int,
    file: UploadFile = ...,
    notes: str | None = Form(None),
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Add a new version to a document."""
    doc = await get_document_with_versions(session, doc_id, user_id)
    if not doc:
        raise NotFoundError("Document", doc_id)
    content = await file.read()
    stored = await get_storage_backend().upload(
        user_id=user_id,
        category=doc.doc_type,
        file_name=file.filename or f"v{len(doc.versions)+1}",
        content=content,
        mime_type=file.content_type,
    )
    v = await add_document_version(
        session,
        doc_id,
        user_id,
        stored.file_path,
        stored.file_name,
        stored.file_size,
        notes,
        stored.storage_provider,
        stored.storage_bucket,
        stored.mime_type,
    )
    return {"id": v.id, "version_number": v.version_number}


@router.delete("/api/documents/{doc_id}/versions/{version_id}")
async def api_delete_version(
    doc_id: int,
    version_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Delete a specific version. Cannot delete the last version."""
    ok = await delete_document_version(session, doc_id, version_id, user_id)
    if not ok:
        raise ValidationError("Version not found or cannot delete the last version")
    return {"ok": True}


@router.post("/api/applications/{app_id}/documents")
async def api_map_document(
    app_id: int,
    body: DocumentMap,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Map a document to an application."""
    m = await map_document_to_application(
        session, app_id, body.document_id, user_id, body.requirement_type
    )
    if not m:
        raise ValidationError("Invalid application or document")
    return {"id": m.id}


@router.delete("/api/applications/{app_id}/documents/{mapping_id}")
async def api_unmap_document(
    app_id: int,
    mapping_id: int,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """Remove document mapping from application."""
    ok = await unmap_document_from_application(session, mapping_id, user_id)
    if not ok:
        raise NotFoundError("Document mapping", mapping_id)
    return {"ok": True}
