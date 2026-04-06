"""
Recruiter supplemental postings (application details): business rules and persistence.
Views should only handle HTTP, auth, and delegate here.
"""
from __future__ import annotations

import json
from pathlib import Path

from django.contrib.auth.models import AbstractBaseUser

from apps.accounts.models import RecruiterApplicationDetail


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def serialize_application_detail(request, row: RecruiterApplicationDetail) -> dict:
    attachment_url = ""
    if row.attachment:
        attachment_url = request.build_absolute_uri(row.attachment.url)
    return {
        "id": row.id,
        "title": row.title,
        "program_name": row.program_name,
        "body": row.body,
        "attachment_url": attachment_url,
        "attachment_original_name": row.attachment_original_name or "",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def _clear_attachment(row: RecruiterApplicationDetail) -> None:
    if row.attachment:
        row.attachment.delete(save=False)


def list_application_details_for_user(request, user: AbstractBaseUser) -> list[dict]:
    rows = RecruiterApplicationDetail.objects.filter(user=user).order_by("-updated_at")
    return [serialize_application_detail(request, r) for r in rows]


def create_application_detail(request, user: AbstractBaseUser) -> tuple[dict, int]:
    title = (request.POST.get("title") or "").strip()
    if not title:
        raise ValueError("title is required")
    program_name = (request.POST.get("program_name") or "").strip()
    body = (request.POST.get("body") or "").strip()
    upload = request.FILES.get("file")
    row = RecruiterApplicationDetail(
        user=user,
        title=title,
        program_name=program_name,
        body=body,
    )
    if upload:
        row.attachment = upload
        row.attachment_original_name = Path(upload.name or "file").name
    row.save()
    return serialize_application_detail(request, row), 201


def get_owned_detail(user: AbstractBaseUser, detail_id: int) -> RecruiterApplicationDetail | None:
    return RecruiterApplicationDetail.objects.filter(id=detail_id, user=user).first()


def patch_application_detail_multipart(request, row: RecruiterApplicationDetail) -> dict:
    if request.POST.get("title") is not None:
        t = (request.POST.get("title") or "").strip()
        if not t:
            raise ValueError("title cannot be empty")
        row.title = t
    if request.POST.get("program_name") is not None:
        row.program_name = (request.POST.get("program_name") or "").strip()
    if request.POST.get("body") is not None:
        row.body = (request.POST.get("body") or "").strip()
    upload = request.FILES.get("file")
    if upload:
        _clear_attachment(row)
        row.attachment = upload
        row.attachment_original_name = Path(upload.name or "file").name
    row.save()
    return serialize_application_detail(request, row)


def patch_application_detail_json(request, row: RecruiterApplicationDetail) -> dict:
    body = _json_body(request)
    if "title" in body:
        t = (body.get("title") or "").strip()
        if not t:
            raise ValueError("title cannot be empty")
        row.title = t
    if "program_name" in body:
        row.program_name = (body.get("program_name") or "").strip()
    if "body" in body:
        row.body = (body.get("body") or "").strip()
    if body.get("clear_attachment") is True:
        _clear_attachment(row)
        row.attachment_original_name = ""
    row.save()
    return serialize_application_detail(request, row)


def delete_application_detail(row: RecruiterApplicationDetail) -> None:
    _clear_attachment(row)
    row.delete()
