from __future__ import annotations

import json
from pathlib import Path

from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt

from config.page_data import APP_NAME, APP_TAGLINE, PAGES, build_nav

from .models import ApplicationStatus, MilestoneStatus
from .services import (
    add_document_version,
    add_to_shortlist,
    create_application,
    create_document,
    ensure_demo_data,
    get_application,
    get_application_documents,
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


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def discovery_page(request):
    user = ensure_demo_data()
    programs = list_programs()
    shortlisted_ids = set(program.id for program in list_shortlisted_programs(user))
    context = _base_context("discovery")
    context.update({"programs": programs, "shortlisted_ids": shortlisted_ids})
    return render(request, "discovery.html", context)


def applications_page(request):
    user = ensure_demo_data()
    shortlisted = list_shortlisted_programs(user)
    applications = list_applications(user)
    available_to_add = list_programs_not_in_shortlist(user)
    context = _base_context("applications")
    context.update({"shortlisted": shortlisted, "applications": applications, "available_to_add": available_to_add})
    return render(request, "applications.html", context)


def timeline_page(request):
    user = ensure_demo_data()
    selected_id = request.GET.get("app")
    applications = list_applications(user)
    selected_application = get_application(user, int(selected_id)) if selected_id else None
    context = _base_context("timeline")
    context.update({"applications": applications, "selected_application": selected_application})
    return render(request, "timeline.html", context)


def documents_page(request):
    user = ensure_demo_data()
    documents = list_documents(user)
    applications = list_applications(user)
    context = _base_context("documents")
    context.update({"documents": documents, "applications": applications})
    return render(request, "documents.html", context)


def application_documents_fragment(request, app_id: int):
    user = ensure_demo_data()
    application = get_application(user, app_id)
    if not application:
        raise Http404("Application not found")
    mappings = get_application_documents(user, app_id)
    return render(request, "partials/app_documents.html", {"application": application, "mappings": mappings})


@csrf_exempt
def api_add_to_shortlist(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
    body = _json_body(request)
    created = add_to_shortlist(user, int(body["program_id"]))
    return JsonResponse({"added": created})


@csrf_exempt
def api_remove_from_shortlist(request, program_id: int):
    if request.method != "DELETE":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
    removed = remove_from_shortlist(user, program_id)
    return JsonResponse({"removed": removed})


@csrf_exempt
def api_create_application(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
    body = _json_body(request)
    try:
        application = create_application(user, int(body["program_id"]))
    except ValueError as error:
        return JsonResponse({"message": str(error)}, status=400)
    return JsonResponse({"id": application.id, "status": application.status})


@csrf_exempt
def api_update_application_status(request, app_id: int):
    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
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
    user = ensure_demo_data()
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
    user = ensure_demo_data()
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
    user = ensure_demo_data()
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
    user = ensure_demo_data()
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
def api_map_document(request, app_id: int):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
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


@csrf_exempt
def api_unmap_document(request, app_id: int, mapping_id: int):
    if request.method != "DELETE":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    user = ensure_demo_data()
    removed = unmap_document_from_application(user, mapping_id)
    return JsonResponse({"removed": removed, "application_id": app_id})
