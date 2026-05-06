"""Admin requirement-template CRUD + recruiter apply-to-listing endpoint.

Templates are admin-curated bundles of:
  - documents: [{key, label, required}]
  - rubric:    [{key, label, weight_pct}]
  - deadlines: [{key, label, offset_days}]

Cloning a template produces a new row with the source as `parent_template`. Versioning is
just cloning with `version = parent.version + 1`. Programs that have already pinned to v1 keep
their FK to the original row, so v2 does not retroactively change live listings.
"""
from __future__ import annotations

import json
from typing import Any

from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_authenticated_account, require_role
from apps.accounts.models import UserRole

from .models import Program, RequirementTemplate


def _serialize_template(template: RequirementTemplate) -> dict[str, Any]:
    return {
        "id": template.id,
        "name": template.name,
        "description": template.description,
        "version": template.version,
        "is_active": template.is_active,
        "parent_template_id": template.parent_template_id,
        "documents": template.documents or [],
        "rubric": template.rubric or [],
        "deadlines": template.deadlines or [],
        "created_at": template.created_at.isoformat() if template.created_at else None,
        "updated_at": template.updated_at.isoformat() if template.updated_at else None,
    }


def _json_body(request) -> dict:
    if not request.body:
        return {}
    try:
        return json.loads(request.body)
    except (ValueError, TypeError):
        return {}


def _coerce_items(value, allowed_keys: tuple[str, ...]) -> list[dict]:
    if not isinstance(value, list):
        return []
    cleaned: list[dict] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        cleaned.append({k: item.get(k) for k in allowed_keys if k in item})
    return cleaned


def _validate_payload(body: dict, *, partial: bool = False) -> tuple[dict, JsonResponse | None]:
    errors: dict[str, str] = {}
    cleaned: dict[str, Any] = {}

    if "name" in body or not partial:
        name = (body.get("name") or "").strip()
        if not name:
            errors["name"] = "Name is required."
        else:
            cleaned["name"] = name

    if "description" in body:
        cleaned["description"] = (body.get("description") or "").strip()

    if "is_active" in body:
        cleaned["is_active"] = bool(body.get("is_active"))

    if "documents" in body:
        cleaned["documents"] = _coerce_items(body.get("documents"), ("key", "label", "required"))
    if "rubric" in body:
        cleaned["rubric"] = _coerce_items(body.get("rubric"), ("key", "label", "weight_pct"))
    if "deadlines" in body:
        cleaned["deadlines"] = _coerce_items(body.get("deadlines"), ("key", "label", "offset_days"))

    if errors:
        return {}, JsonResponse({"detail": "Validation failed", "errors": errors}, status=400)
    return cleaned, None


@csrf_exempt
def api_templates_list_create(request):
    account, error = require_authenticated_account(request)
    if error:
        return error

    if request.method == "GET":
        # Recruiters need to see templates so they can apply them; admins see + manage.
        if account.role not in (UserRole.ADMIN, UserRole.RECRUITER):
            return JsonResponse({"detail": "Forbidden"}, status=403)
        templates = RequirementTemplate.objects.filter(is_active=True).order_by("name", "-version")
        return JsonResponse({"templates": [_serialize_template(t) for t in templates]})

    if request.method == "POST":
        _admin, gate_error = require_role(request, UserRole.ADMIN)
        if gate_error:
            return gate_error
        body = _json_body(request)
        cleaned, err = _validate_payload(body, partial=False)
        if err:
            return err
        template = RequirementTemplate.objects.create(
            created_by=account.user,
            **cleaned,
        )
        return JsonResponse(_serialize_template(template), status=201)

    return JsonResponse({"detail": "Method not allowed"}, status=405)


@csrf_exempt
def api_template_detail(request, template_id: int):
    account, error = require_authenticated_account(request)
    if error:
        return error

    template = RequirementTemplate.objects.filter(id=template_id).first()
    if template is None:
        return JsonResponse({"detail": "Template not found"}, status=404)

    if request.method == "GET":
        if account.role not in (UserRole.ADMIN, UserRole.RECRUITER):
            return JsonResponse({"detail": "Forbidden"}, status=403)
        return JsonResponse(_serialize_template(template))

    _admin, gate_error = require_role(request, UserRole.ADMIN)
    if gate_error:
        return gate_error

    if request.method == "PATCH":
        body = _json_body(request)
        cleaned, err = _validate_payload(body, partial=True)
        if err:
            return err
        for k, v in cleaned.items():
            setattr(template, k, v)
        template.save()
        return JsonResponse(_serialize_template(template))

    if request.method == "DELETE":
        # Soft-delete: keep applied listings working, just hide from list views.
        template.is_active = False
        template.save(update_fields=["is_active", "updated_at"])
        return JsonResponse({"ok": True})

    return JsonResponse({"detail": "Method not allowed"}, status=405)


@csrf_exempt
def api_template_clone(request, template_id: int):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error
    _admin, gate_error = require_role(request, UserRole.ADMIN)
    if gate_error:
        return gate_error

    source = RequirementTemplate.objects.filter(id=template_id).first()
    if source is None:
        return JsonResponse({"detail": "Template not found"}, status=404)

    body = _json_body(request)
    bump = bool(body.get("bump_version"))
    name_override = (body.get("name") or "").strip()

    with transaction.atomic():
        clone = RequirementTemplate.objects.create(
            name=name_override or (source.name if bump else f"{source.name} (copy)"),
            description=source.description,
            version=source.version + 1 if bump else 1,
            parent_template=source,
            documents=list(source.documents or []),
            rubric=list(source.rubric or []),
            deadlines=list(source.deadlines or []),
            created_by=account.user,
        )
    return JsonResponse(_serialize_template(clone), status=201)


@csrf_exempt
def api_apply_template_to_listing(request, listing_id: int):
    """Recruiter pins a template to one of their listings.

    The listing's `applied_template` FK drives the missing-document checklist for every
    application against this program. Rubric criteria from the template are seeded into
    `Program.listing_details['rubric_criteria']` so the existing recruiter rubric editor
    picks them up unchanged."""
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error
    _gate_account, gate_error = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if gate_error:
        return gate_error

    program = Program.objects.filter(id=listing_id).first()
    if program is None:
        return JsonResponse({"detail": "Listing not found"}, status=404)

    if account.role == UserRole.RECRUITER and program.created_by_id != account.user_id:
        return JsonResponse({"detail": "You do not own this listing."}, status=403)

    body = _json_body(request)
    template_id = body.get("template_id")
    if not template_id:
        return JsonResponse({"detail": "template_id required"}, status=400)

    template = RequirementTemplate.objects.filter(id=template_id, is_active=True).first()
    if template is None:
        return JsonResponse({"detail": "Template not found"}, status=404)

    program.applied_template = template
    details = dict(program.listing_details or {})
    if template.rubric:
        details["rubric_criteria"] = list(template.rubric)
    if template.documents:
        details["required_documents"] = list(template.documents)
    program.listing_details = details
    program.save(update_fields=["applied_template", "listing_details"])

    return JsonResponse({
        "ok": True,
        "program_id": program.id,
        "template": _serialize_template(template),
    })
