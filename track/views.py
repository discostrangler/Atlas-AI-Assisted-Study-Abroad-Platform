"""API views for Track Application. Matches FastAPI endpoints for frontend compatibility."""
import os
from datetime import datetime, date, timedelta
from pathlib import Path

from django.conf import settings
from django.db import models, transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import (
    Application,
    ApplicationDocument,
    Document,
    DocumentVersion,
    Milestone,
    Program,
    Shortlist,
    Task,
    User,
)

UPLOAD_DIR = Path(settings.MEDIA_ROOT)
DEMO_USER_ID = getattr(settings, "DEMO_USER_ID", 1)


def _user_id(request):
    return DEMO_USER_ID


def _json_response(data, status=200):
    return JsonResponse(data, safe=False, status=status)


def _err(msg, status=400):
    return JsonResponse({"detail": msg}, status=status)


def _compute_milestone_status(milestone):
    tasks = list(milestone.tasks.all())
    if not tasks:
        return milestone.status
    completed = sum(1 for t in tasks if t.completed)
    if completed == 0:
        return Milestone.Status.PENDING
    if completed >= len(tasks):
        return Milestone.Status.COMPLETED
    return Milestone.Status.IN_PROGRESS


def _due_date_info(due_value):
    """Return (due_date_iso, due_date_display, days_remaining) or (None, None, None)."""
    if due_value is None:
        return None, None, None
    d = due_value.date() if hasattr(due_value, "date") else due_value
    today = date.today()
    days = (d - today).days
    return d.isoformat(), d.strftime("%b %d, %Y"), days


# --- Applications overview ---
@require_http_methods(["GET"])
def api_applications_overview(request):
    user_id = _user_id(request)
    shortlisted = list(
        Program.objects.filter(shortlist_items__user_id=user_id)
        .exclude(applications__user_id=user_id)
        .distinct()
    )
    applied_ids = set(Application.objects.filter(user_id=user_id).values_list("program_id", flat=True))
    available = list(Program.objects.exclude(shortlist_items__user_id=user_id).order_by("name"))
    applications = list(
        Application.objects.filter(user_id=user_id)
        .select_related("program")
        .order_by("-updated_at")
    )
    return _json_response({
        "shortlisted": [{"id": p.id, "name": p.name, "university": p.university, "country": p.country} for p in shortlisted],
        "available_to_add": [{"id": p.id, "name": p.name, "university": p.university, "country": p.country} for p in available],
        "applications": [
            {
                "id": a.id,
                "status": a.status,
                "program": {"id": a.program.id, "name": a.program.name, "university": a.program.university, "country": a.program.country},
            }
            for a in applications
        ],
    })


# --- Shortlist ---
@require_http_methods(["POST"])
@csrf_exempt
def api_add_shortlist(request):
    import json
    user_id = _user_id(request)
    data = json.loads(request.body)
    program_id = data.get("program_id")
    if not program_id:
        return _err("program_id required", 400)
    if Shortlist.objects.filter(user_id=user_id, program_id=program_id).exists():
        return _err("Already in shortlist", 400)
    Shortlist.objects.create(user_id=user_id, program_id=program_id)
    return _json_response({"ok": True})


@require_http_methods(["DELETE"])
@csrf_exempt
def api_remove_shortlist(request, program_id):
    user_id = _user_id(request)
    deleted = Shortlist.objects.filter(user_id=user_id, program_id=program_id).delete()
    if deleted[0] == 0:
        return _err("Not found", 404)
    return _json_response({"ok": True})


# --- Applications ---
@require_http_methods(["POST"])
@csrf_exempt
def api_create_application(request):
    import json
    user_id = _user_id(request)
    data = json.loads(request.body)
    program_id = data.get("program_id")
    program_data = data.get("program")

    program = None
    if program_id is not None:
        try:
            pid = int(program_id)
            program = Program.objects.filter(id=pid).first()
        except (TypeError, ValueError):
            pass

    if program is None and program_data and isinstance(program_data, dict):
        name = program_data.get("name") or program_data.get("program")
        university = program_data.get("university")
        country = program_data.get("country") or ""
        if name and university:
            program, _ = Program.objects.get_or_create(
                name=name, university=university,
                defaults={"country": country or "", "major": "", "intake_term": ""}
            )

    if program is None:
        return _err("program_id or program (name, university, country) required", 400)
    if Application.objects.filter(user_id=user_id, program_id=program.id).exists():
        return _err("Application for this program already exists", 400)
    base = datetime.utcnow()
    offsets = [14, 28, 42, 56]  # days from now for each milestone
    with transaction.atomic():
        app = Application.objects.create(user_id=user_id, program_id=program.id)
        for idx, (name, order) in enumerate([("Requirements", 0), ("Preparation", 1), ("Submission", 2), ("Decision", 3)]):
            tasks_map = {
                "Requirements": ["Gather transcripts", "Request recommendations", "Prepare CV"],
                "Preparation": ["Draft personal statement", "Tailor documents per program"],
                "Submission": ["Submit application", "Pay fees", "Send documents"],
                "Decision": ["Track decision", "Accept/decline offer"],
            }
            due = base + timedelta(days=offsets[idx]) if idx < len(offsets) else None
            m = Milestone.objects.create(application=app, name=name, order=order, due_date=due)
            for i, tname in enumerate(tasks_map.get(name, [])):
                Task.objects.create(milestone=m, name=tname, order=i)
    return _json_response({"id": app.id, "status": app.status})


@require_http_methods(["GET"])
def api_application_detail(request, app_id):
    """Return full application with program details, milestones, tasks, and documents count."""
    user_id = _user_id(request)
    try:
        app = Application.objects.select_related("program").get(id=app_id, user_id=user_id)
    except Application.DoesNotExist:
        return _err("Not found", 404)
    milestones = list(app.milestones.prefetch_related("tasks").order_by("order"))
    for m in milestones:
        m.status = _compute_milestone_status(m)
        m.save()
    docs_count = ApplicationDocument.objects.filter(application=app).count()
    return _json_response({
        "id": app.id,
        "status": app.status,
        "notes": app.notes or "",
        "created_at": app.created_at.isoformat() if app.created_at else None,
        "updated_at": app.updated_at.isoformat() if app.updated_at else None,
        "program": {
            "id": app.program.id,
            "name": app.program.name,
            "university": app.program.university,
            "country": app.program.country,
            "major": app.program.major,
            "intake_term": app.program.intake_term,
        },
        "milestones": [
            (lambda ddi: {
                "id": m.id,
                "name": m.name,
                "status": m.status,
                "order": m.order,
                "due_date": ddi[0],
                "due_date_display": ddi[1],
                "days_remaining": ddi[2],
                "tasks": [
                    {"id": t.id, "name": t.name, "completed": t.completed, "order": t.order, "due_date_display": ddi[1], "days_remaining": ddi[2]}
                    for t in m.tasks.all().order_by("order")
                ],
            })(_due_date_info(m.due_date))
            for m in milestones
        ],
        "documents_count": docs_count,
    })


@require_http_methods(["PATCH"])
@csrf_exempt
def api_update_status(request, app_id):
    import json
    user_id = _user_id(request)
    data = json.loads(request.body)
    status = data.get("status")
    if not status:
        return _err("status required", 400)
    try:
        app = Application.objects.get(id=app_id, user_id=user_id)
    except Application.DoesNotExist:
        return _err("Not found", 404)
    app.status = status
    app.save()
    return _json_response({"id": app.id, "status": app.status})


# --- Timeline ---
@require_http_methods(["GET"])
def api_timeline_overview(request):
    user_id = _user_id(request)
    app_id = request.GET.get("app")
    applications = list(
        Application.objects.filter(user_id=user_id)
        .select_related("program")
        .prefetch_related("milestones")
        .order_by("-updated_at")
    )

    def app_deadline_info(app):
        milestones_with_due = [m for m in app.milestones.all() if m.due_date]
        if not milestones_with_due:
            return None, None, None
        latest = max(m.due_date for m in milestones_with_due)
        return _due_date_info(latest)

    apps_json = []
    for a in applications:
        _, ddl_display, days = app_deadline_info(a)
        apps_json.append({
            "id": a.id,
            "status": a.status,
            "program": {"id": a.program.id, "name": a.program.name, "university": a.program.university, "country": a.program.country},
            "due_date_display": ddl_display,
            "days_remaining": days,
        })

    selected = None
    if app_id:
        try:
            app = Application.objects.get(id=app_id, user_id=user_id)
        except Application.DoesNotExist:
            pass
        else:
            milestones = list(app.milestones.prefetch_related("tasks").order_by("order"))
            for m in milestones:
                m.status = _compute_milestone_status(m)
                m.save()
            _, app_ddl, app_days = app_deadline_info(app)
            selected = {
                "id": app.id,
                "status": app.status,
                "program": {"id": app.program.id, "name": app.program.name, "university": app.program.university, "country": app.program.country},
                "due_date_display": app_ddl,
                "days_remaining": app_days,
                "milestones": [
                    {
                        "id": m.id,
                        "name": m.name,
                        "status": m.status,
                        "due_date": ddi[0],
                        "due_date_display": ddi[1],
                        "days_remaining": ddi[2],
                        "tasks": [
                            {"id": t.id, "name": t.name, "completed": t.completed, "due_date_display": ddi[1], "days_remaining": ddi[2]}
                            for t in m.tasks.all().order_by("order")
                        ],
                    }
                    for m in milestones
                    for ddi in [_due_date_info(m.due_date)]
                ],
            }
    return _json_response({"applications": apps_json, "selected_application": selected})


@require_http_methods(["POST"])
@csrf_exempt
def api_toggle_task(request, task_id):
    user_id = _user_id(request)
    try:
        t = Task.objects.select_related("milestone").get(milestone__application__user_id=user_id, id=task_id)
    except Task.DoesNotExist:
        return _err("Not found", 404)
    t.completed = not t.completed
    t.completed_at = datetime.utcnow() if t.completed else None
    t.save()
    m = t.milestone
    m.status = _compute_milestone_status(m)
    m.save()
    return _json_response({"id": t.id, "completed": t.completed, "milestone_id": m.id, "milestone_status": m.status})


# --- Application documents ---
@require_http_methods(["GET"])
def api_application_documents(request, app_id):
    user_id = _user_id(request)
    try:
        app = Application.objects.get(id=app_id, user_id=user_id)
    except Application.DoesNotExist:
        return _err("Not found", 404)
    mappings = ApplicationDocument.objects.filter(application=app).select_related("document").prefetch_related("document__versions")
    docs_json = []
    for m in mappings:
        doc = m.document
        versions = list(doc.versions.all().order_by("-version_number"))
        docs_json.append({
            "id": doc.id,
            "mapping_id": m.id,
            "doc_type": doc.doc_type,
            "label": doc.label,
            "requirement_type": m.requirement_type,
            "versions": [
                {"id": v.id, "version_number": v.version_number, "file_name": v.file_name, "file_size": v.file_size, "created_at": v.created_at.isoformat() if v.created_at else None}
                for v in versions
            ],
        })
    return _json_response({
        "application": {"id": app.id, "program": {"name": app.program.name, "university": app.program.university}},
        "documents": docs_json,
    })


@require_http_methods(["POST"])
@csrf_exempt
def api_upload_document_to_application(request, app_id):
    user_id = _user_id(request)
    try:
        app = Application.objects.get(id=app_id, user_id=user_id)
    except Application.DoesNotExist:
        return _err("Not found", 404)
    doc_type = request.POST.get("doc_type", "other").lower().strip()
    req_type = request.POST.get("requirement_type") or None
    f = request.FILES.get("file")
    if not f:
        return _err("file required", 400)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{user_id}_{doc_type}_{f.name}"
    with open(path, "wb") as out:
        for chunk in f.chunks():
            out.write(chunk)
    with transaction.atomic():
        doc = Document.objects.create(user_id=user_id, doc_type=doc_type, label=doc_type.upper())
        DocumentVersion.objects.create(document=doc, version_number=1, file_path=str(path), file_name=f.name, file_size=f.size)
        m = ApplicationDocument.objects.create(application=app, document=doc, requirement_type=req_type)
    return _json_response({"id": doc.id, "mapping_id": m.id, "doc_type": doc.doc_type})


@require_http_methods(["DELETE"])
@csrf_exempt
def api_unmap_document(request, app_id, mapping_id):
    user_id = _user_id(request)
    deleted = ApplicationDocument.objects.filter(id=mapping_id, application_id=app_id, application__user_id=user_id).delete()
    if deleted[0] == 0:
        return _err("Not found", 404)
    return _json_response({"ok": True})


# --- Document versions ---
@require_http_methods(["POST"])
@csrf_exempt
def api_add_version(request, doc_id):
    user_id = _user_id(request)
    try:
        doc = Document.objects.get(id=doc_id, user_id=user_id)
    except Document.DoesNotExist:
        return _err("Not found", 404)
    f = request.FILES.get("file")
    if not f:
        return _err("file required", 400)
    notes = request.POST.get("notes") or None
    next_ver = (doc.versions.aggregate(models.Max("version_number"))["version_number__max"] or 0) + 1
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{user_id}_{doc.doc_type}_v{next_ver}_{f.name}"
    with open(path, "wb") as out:
        for chunk in f.chunks():
            out.write(chunk)
    v = DocumentVersion.objects.create(document=doc, version_number=next_ver, file_path=str(path), file_name=f.name, file_size=f.size, notes=notes)
    return _json_response({"id": v.id, "version_number": v.version_number})


@require_http_methods(["DELETE"])
@csrf_exempt
def api_delete_version(request, doc_id, version_id):
    user_id = _user_id(request)
    try:
        doc = Document.objects.prefetch_related("versions").get(id=doc_id, user_id=user_id)
    except Document.DoesNotExist:
        return _err("Not found", 404)
    versions = list(doc.versions.all())
    if len(versions) <= 1:
        return _err("Cannot delete the last version", 400)
    vid = int(version_id)
    target = next((v for v in versions if v.id == vid), None)
    if not target:
        return _err("Not found", 404)
    ApplicationDocument.objects.filter(document_version_id=vid).update(document_version_id=None)
    target.delete()
    return _json_response({"ok": True})


# --- Planning (delegates to app.planning_service) ---
def _get_planning_service():
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent.parent
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    from app.planning_service import (
        build_planning_overview,
        export_plan_ical,
        generate_personalized_plan,
    )
    from app.planning_service import PlanningConfigError, PlanningGenerationError
    return build_planning_overview, export_plan_ical, generate_personalized_plan, PlanningConfigError, PlanningGenerationError


@require_http_methods(["GET"])
def api_planning_overview(request):
    try:
        build_planning_overview, _, _, _, _ = _get_planning_service()
        return _json_response(build_planning_overview())
    except Exception as e:
        return _err(str(e), 503)


@require_http_methods(["POST"])
@csrf_exempt
def api_planning_generate(request):
    import json
    try:
        _, _, generate_personalized_plan, PlanningConfigError, PlanningGenerationError = _get_planning_service()
        data = json.loads(request.body)
        app_id = str(data.get("application_id", ""))
        pace = data.get("pace", "balanced")
        return _json_response(generate_personalized_plan(app_id, pace))
    except PlanningConfigError as e:
        return _err(str(e), 503)
    except PlanningGenerationError as e:
        return _err(str(e), 502)
    except KeyError as e:
        return _err(f"Planning resource not found: {e.args[0]}", 404)
    except Exception as e:
        return _err(str(e), 500)


@require_http_methods(["GET"])
def api_planning_export_ics(request):
    from django.http import HttpResponse
    try:
        _, export_plan_ical, _, PlanningConfigError, PlanningGenerationError = _get_planning_service()
        app_id = request.GET.get("application_id", "")
        pace = request.GET.get("pace", "balanced")
        ical_payload = export_plan_ical(app_id, pace)
        filename = f"{app_id}-{pace}-plan.ics"
        response = HttpResponse(ical_payload, content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response
    except PlanningConfigError as e:
        return _err(str(e), 503)
    except PlanningGenerationError as e:
        return _err(str(e), 502)
    except KeyError as e:
        return _err(f"Planning resource not found: {e.args[0]}", 404)
