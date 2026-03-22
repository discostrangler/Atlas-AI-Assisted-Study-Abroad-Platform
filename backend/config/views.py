"""Base Django views for the migrated backend."""
from __future__ import annotations

from django.http import Http404, JsonResponse
from django.shortcuts import render

from .page_data import APP_NAME, APP_TAGLINE, PAGES, build_nav


def _base_context(slug: str) -> dict:
    page = PAGES[slug]
    nav = build_nav()
    return {
        "app_name": APP_NAME,
        "app_tagline": APP_TAGLINE,
        "page": page,
        "page_slug": slug,
        "nav": nav,
        "feature_pages": [item for item in nav if item["slug"] != "dashboard"],
    }


def home(request):
    return render(request, "page.html", _base_context("dashboard"))


def tab_page(request, slug: str):
    if slug not in PAGES or slug in {"applications", "timeline", "documents", "discovery"}:
        raise Http404("Page not found")
    return render(request, "page.html", _base_context(slug))


def healthz(_request):
    return JsonResponse({"status": "ok"})
