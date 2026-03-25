"""Base Django views for the migrated backend."""
from __future__ import annotations

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import redirect

TAB_REDIRECTS = {
    "planning": "/planning",
}

def _frontend_url(path: str = "/") -> str:
    return f"{settings.FRONTEND_APP_URL.rstrip('/')}{path}"


def home(request):
    return redirect(_frontend_url("/"))


def tab_page(request, slug: str):
    return redirect(_frontend_url(TAB_REDIRECTS.get(slug, "/")))


def healthz(_request):
    return JsonResponse({"status": "ok"})
