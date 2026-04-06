from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from time import time_ns

from django.conf import settings
from django.http import Http404, JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from config.page_data import APP_NAME, APP_TAGLINE, PAGES, build_nav

from .models import ApplicationStatus, MilestoneStatus, Program
from .services import (
    add_document_version,
    add_to_shortlist,
    create_application,
    create_document,
    delete_document_version,
    ensure_demo_data,
    get_application,
    get_application_documents,
    get_document_by_type,
    list_applications,
    list_documents,
    list_programs,
    list_programs_not_in_shortlist,
    list_shortlisted_programs,
    map_document_to_application,
    remove_from_shortlist,
    save_uploaded_file,
    toggle_task,
    unmap_document_from_application,
    update_application_status,
    update_milestone_status,
    update_version_file_name,
)


def _base_context(slug: str) -> dict:
    nav = build_nav()
    return {
        "app_name": APP_NAME,
        "app_tagline": APP_TAGLINE,
        "page": PAGES[slug],
        "page_slug": slug,
        "nav": nav,
        "feature_pages": [item for item in nav if item["slug"] != "dashboard"],
    }


def _frontend_url(path: str = "/") -> str:
    return f"{settings.FRONTEND_APP_URL.rstrip('/')}{path}"


def _get_student_user(request):
    ensure_demo_data()
    account, error = require_role(request, UserRole.STUDENT)
    if error:
        return None, error
    return account.user, None


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def _due_date_info(due_value):
    """Return (due_date_iso, due_date_display, days_remaining) or (None, None, None)."""
    if due_value is None:
        return None, None, None
    d = due_value.date() if hasattr(due_value, "date") else due_value
    if isinstance(d, str):
        d = date.fromisoformat(d)
    today = date.today()
    days = (d - today).days
    return d.isoformat(), d.strftime("%b %d, %Y"), days


def discovery_page(request):
    return redirect(_frontend_url("/discovery"))


def applications_page(request):
    return redirect(_frontend_url("/applications"))


def timeline_page(request):
    app_id = request.GET.get("app")
    suffix = f"?app={app_id}" if app_id else ""
    return redirect(_frontend_url(f"/timeline{suffix}"))


def documents_page(request):
    app_id = request.GET.get("app")
    suffix = f"?app={app_id}" if app_id else ""
    return redirect(_frontend_url(f"/documents{suffix}"))


def application_documents_fragment(request, app_id: int):
    user, error = _get_student_user(request)
    if error:
        return error
    application = get_application(user, app_id)
    if not application:
        raise Http404("Application not found")
    mappings = get_application_documents(user, app_id)
    return render(request, "partials/app_documents.html", {"application": application, "mappings": mappings})


def api_applications_overview(request):
    """Return shortlisted programs, available to add, and applications for the React frontend."""
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    shortlisted = list(
        Program.objects.filter(shortlist_items__user=user)
        .exclude(applications__user=user)
        .distinct()
        .order_by("name")
    )
    applications = list_applications(user)
    available_to_add = list_programs_not_in_shortlist(user)
    return JsonResponse(
        {
            "shortlisted": [
                {"id": p.id, "name": p.name, "university": p.university, "country": p.country}
                for p in shortlisted
            ],
            "available_to_add": [
                {"id": p.id, "name": p.name, "university": p.university, "country": p.country}
                for p in available_to_add
            ],
            "applications": [
                {
                    "id": a.id,
                    "status": a.status,
                    "decision_outcome": a.decision_outcome or None,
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
    )


def api_application_detail(request, app_id: int):
    """Return full application with program, milestones, tasks for the React frontend."""
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    application = get_application(user, app_id)
    if not application:
        return JsonResponse({"detail": "Not found"}, status=404)
    docs_count = application.document_mappings.count()
    milestones = list(application.milestones.prefetch_related("tasks").order_by("order"))
    return JsonResponse(
        {
            "id": application.id,
            "status": application.status,
            "decision_outcome": application.decision_outcome or None,
            "notes": application.notes or "",
            "created_at": application.created_at.isoformat() if application.created_at else None,
            "updated_at": application.updated_at.isoformat() if application.updated_at else None,
            "program": {
                "id": application.program.id,
                "name": application.program.name,
                "university": application.program.university,
                "country": application.program.country,
                "major": application.program.major,
                "intake_term": application.program.intake_term,
            },
            "milestones": [
                {
                    "id": m.id,
                    "name": m.name,
                    "status": m.status,
                    "order": m.order,
                    "due_date": _due_date_info(m.due_date)[0],
                    "due_date_display": _due_date_info(m.due_date)[1],
                    "days_remaining": _due_date_info(m.due_date)[2],
                    "tasks": [
                        {
                            "id": t.id,
                            "name": t.name,
                            "completed": t.completed,
                            "order": t.order,
                            "due_date_display": _due_date_info(m.due_date)[1],
                            "days_remaining": _due_date_info(m.due_date)[2],
                        }
                        for t in m.tasks.all().order_by("order")
                    ],
                }
                for m in milestones
            ],
            "documents_count": docs_count,
        }
    )


def api_timeline_overview(request):
    """Return applications list and optionally selected application for timeline tab."""
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    app_id = request.GET.get("app")
    applications = list_applications(user)

    def app_deadline_info(app):
        milestones_with_due = [m for m in app.milestones.all() if m.due_date]
        if not milestones_with_due:
            return None, None, None
        latest = max(m.due_date for m in milestones_with_due)
        return _due_date_info(latest)

    apps_json = [
        {
            "id": a.id,
            "status": a.status,
            "decision_outcome": a.decision_outcome or None,
            "program": {
                "id": a.program.id,
                "name": a.program.name,
                "university": a.program.university,
                "country": a.program.country,
            },
            "due_date_display": app_deadline_info(a)[1],
            "days_remaining": app_deadline_info(a)[2],
        }
        for a in applications
    ]

    selected = None
    if app_id:
        application = get_application(user, int(app_id))
        if application:
            milestones = list(application.milestones.prefetch_related("tasks").order_by("order"))
            _, app_ddl, app_days = app_deadline_info(application)
            selected = {
                "id": application.id,
                "status": application.status,
                "decision_outcome": application.decision_outcome or None,
                "program": {
                    "id": application.program.id,
                    "name": application.program.name,
                    "university": application.program.university,
                    "country": application.program.country,
                },
                "due_date_display": app_ddl,
                "days_remaining": app_days,
                "milestones": [
                    {
                        "id": m.id,
                        "name": m.name,
                        "status": m.status,
                        "due_date": _due_date_info(m.due_date)[0],
                        "due_date_display": _due_date_info(m.due_date)[1],
                        "days_remaining": _due_date_info(m.due_date)[2],
                        "tasks": [
                            {
                                "id": t.id,
                                "name": t.name,
                                "completed": t.completed,
                                "due_date_display": _due_date_info(m.due_date)[1],
                                "days_remaining": _due_date_info(m.due_date)[2],
                            }
                            for t in m.tasks.all().order_by("order")
                        ],
                    }
                    for m in milestones
                ],
            }
    return JsonResponse({"applications": apps_json, "selected_application": selected})


@csrf_exempt
def api_add_to_shortlist(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    body = _json_body(request)
    created = add_to_shortlist(user, int(body["program_id"]))
    return JsonResponse({"added": created})


@csrf_exempt
def api_remove_from_shortlist(request, program_id: int):
    if request.method != "DELETE":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    removed = remove_from_shortlist(user, program_id)
    return JsonResponse({"removed": removed})


@csrf_exempt
def api_create_application(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    body = _json_body(request)
    program_id = body.get("program_id")
    program_data = body.get("program")

    program = None
    if program_id is not None:
        try:
            program = Program.objects.filter(id=int(program_id)).first()
        except (TypeError, ValueError):
            pass
    if program is None and program_data and isinstance(program_data, dict):
        name = program_data.get("name") or program_data.get("program")
        university = program_data.get("university")
        country = (program_data.get("country") or "").strip()
        if name and university:
            program, _ = Program.objects.get_or_create(
                name=name.strip(),
                university=university.strip(),
                defaults={"country": country or "", "major": "", "intake_term": ""},
            )

    if program is None:
        return JsonResponse(
            {"message": "program_id or program (name, university, country) required"},
            status=400,
        )
    try:
        application = create_application(user, program.id)
    except ValueError as error:
        return JsonResponse({"message": str(error)}, status=400)
    return JsonResponse({"id": application.id, "status": application.status})


@csrf_exempt
def api_update_application_status(request, app_id: int):
    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    body = _json_body(request)
    status = body.get("status", "")
    if status not in ApplicationStatus.values:
        return JsonResponse({"message": f"Invalid status: {status}"}, status=400)
    application = update_application_status(user, app_id, status)
    if not application:
        return JsonResponse({"message": "Application not found"}, status=404)
    return JsonResponse({"id": application.id, "status": application.status})


@csrf_exempt
def api_update_milestone_status(request, milestone_id: int):
    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    body = _json_body(request)
    status = body.get("status", "")
    if status not in MilestoneStatus.values:
        return JsonResponse({"message": f"Invalid status: {status}"}, status=400)
    milestone = update_milestone_status(user, milestone_id, status)
    if not milestone:
        return JsonResponse({"message": "Milestone not found"}, status=404)
    return JsonResponse({"id": milestone.id, "status": milestone.status})


@csrf_exempt
def api_toggle_task(request, task_id: int):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    task = toggle_task(user, task_id)
    if not task:
        return JsonResponse({"message": "Task not found"}, status=404)
    return JsonResponse(
        {
            "id": task.id,
            "completed": task.completed,
            "milestone_id": task.milestone_id,
            "milestone_status": task.milestone.status,
        }
    )


@csrf_exempt
def api_create_document(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    upload = request.FILES.get("file")
    doc_type = (request.POST.get("doc_type") or "other").strip().lower()
    label = request.POST.get("label") or None
    if not upload:
        return JsonResponse({"detail": "File is required"}, status=400)
    safe_name = Path(upload.name or "upload").name
    file_path, file_size = save_uploaded_file(upload, f"{user.id}_{doc_type}_{safe_name}")
    document = create_document(user, doc_type, file_path, safe_name, file_size, label)
    return JsonResponse({"id": document.id, "doc_type": document.doc_type})


@csrf_exempt
def api_add_document_version(request, doc_id: int):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    upload = request.FILES.get("file")
    notes = request.POST.get("notes") or None
    if not upload:
        return JsonResponse({"detail": "File is required"}, status=400)
    safe_name = Path(upload.name or "upload").name
    file_path, file_size = save_uploaded_file(upload, f"{user.id}_{doc_id}_{safe_name}")
    version = add_document_version(user, doc_id, file_path, safe_name, file_size, notes)
    if not version:
        return JsonResponse({"detail": "Document not found"}, status=404)
    return JsonResponse({"id": version.id, "version_number": version.version_number})


@csrf_exempt
def api_document_version_detail(request, doc_id: int, version_id: int):
    """PATCH: rename file_name. DELETE: remove version (not if last)."""
    user, error = _get_student_user(request)
    if error:
        return error
    if request.method == "PATCH":
        body = _json_body(request)
        file_name = body.get("file_name")
        if file_name is None or not str(file_name).strip():
            return JsonResponse({"detail": "file_name required"}, status=400)
        version = update_version_file_name(user, doc_id, version_id, str(file_name).strip())
        if not version:
            return JsonResponse({"detail": "Not found"}, status=404)
        return JsonResponse({"id": version.id, "file_name": version.file_name})
    if request.method == "DELETE":
        ok = delete_document_version(user, doc_id, version_id)
        if not ok:
            return JsonResponse({"detail": "Not found or cannot delete the last version"}, status=400)
        return JsonResponse({"ok": True})
    return JsonResponse({"detail": "Method not allowed"}, status=405)


@csrf_exempt
def api_upload_document_to_application(request, app_id: int):
    """Upload file: if doc_type exists (case-insensitive), add version; else create new document."""
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    application = get_application(user, app_id)
    if not application:
        return JsonResponse({"detail": "Application not found"}, status=404)
    upload = request.FILES.get("file")
    if not upload:
        return JsonResponse({"detail": "File is required"}, status=400)
    doc_type = (request.POST.get("doc_type") or "other").strip().lower()
    req_type = (request.POST.get("requirement_type") or "").strip() or None
    safe_name = Path(upload.name or "upload").name

    existing_doc = get_document_by_type(user, doc_type)
    if existing_doc:
        file_path, file_size = save_uploaded_file(upload, f"{user.id}_{doc_type}_v{time_ns()}_{safe_name}")
        version = add_document_version(user, existing_doc.id, file_path, safe_name, file_size, None)
        mapping = map_document_to_application(
            user, app_id, existing_doc.id,
            requirement_type=req_type,
            document_version_id=version.id,
        )
        return JsonResponse({
            "id": existing_doc.id,
            "mapping_id": mapping.id,
            "doc_type": existing_doc.doc_type,
            "version_added": True,
        })
    file_path, file_size = save_uploaded_file(upload, f"{user.id}_{doc_type}_{safe_name}")
    document = create_document(user, doc_type, file_path, safe_name, file_size, doc_type.upper())
    mapping = map_document_to_application(user, app_id, document.id, requirement_type=req_type, document_version_id=document.versions.first().id)
    return JsonResponse({"id": document.id, "mapping_id": mapping.id, "doc_type": document.doc_type})


@csrf_exempt
def api_application_documents(request, app_id: int):
    """GET: list documents for application. POST: map existing document to application."""
    user, error = _get_student_user(request)
    if error:
        return error
    application = get_application(user, app_id)
    if not application:
        return JsonResponse({"detail": "Not found"}, status=404)

    if request.method == "GET":
        mappings = get_application_documents(user, app_id)
        docs_json = []
        for m in mappings:
            doc = m.document
            versions = list(doc.versions.all().order_by("-version_number"))
            docs_json.append(
                {
                    "id": doc.id,
                    "mapping_id": m.id,
                    "doc_type": doc.doc_type,
                    "label": doc.label or "",
                    "requirement_type": m.requirement_type or "",
                    "versions": [
                        {
                            "id": v.id,
                            "version_number": v.version_number,
                            "file_name": v.file_name or "",
                            "file_size": v.file_size,
                            "created_at": v.created_at.isoformat() if v.created_at else None,
                        }
                        for v in versions
                    ],
                }
            )
        return JsonResponse(
            {
                "application": {
                    "id": application.id,
                    "program": {
                        "name": application.program.name,
                        "university": application.program.university,
                    },
                },
                "documents": docs_json,
            }
        )

    if request.method == "POST":
        body = _json_body(request)
        mapping = map_document_to_application(
            user,
            app_id,
            int(body["document_id"]),
            body.get("requirement_type"),
            body.get("document_version_id"),
        )
        if not mapping:
            return JsonResponse({"detail": "Application or document not found"}, status=404)
        return JsonResponse({"id": mapping.id})

    return JsonResponse({"detail": "Method not allowed"}, status=405)


@csrf_exempt
def api_unmap_document(request, app_id: int, mapping_id: int):
    if request.method != "DELETE":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user, error = _get_student_user(request)
    if error:
        return error
    removed = unmap_document_from_application(user, mapping_id)
    return JsonResponse({"removed": removed, "application_id": app_id})
