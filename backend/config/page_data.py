"""Shared page metadata for Django-rendered backend pages."""
from __future__ import annotations

from django.conf import settings

APP_NAME = settings.APP_NAME
APP_TAGLINE = settings.APP_TAGLINE

PAGES: dict[str, dict] = {
    "dashboard": {
        "nav_label": "Overview",
        "eyebrow": "Django Backend",
        "headline": "Atlas backend migrated into a dedicated Django project",
        "summary": "The backend now lives under a separate Django folder and serves planning APIs plus track-application workflows.",
        "badges": ["Django backend", "React frontend", "Gemini planning"],
        "metrics": [
            {"value": "Django", "label": "server framework"},
            {"value": "SQLite", "label": "default local db"},
            {"value": "React", "label": "frontend client"},
        ],
        "cards": [
            {"title": "Planning API preserved", "text": "The frontend still talks to the same planning endpoints through the Vite proxy."},
            {"title": "Tracking pages migrated", "text": "Applications, timeline, documents, and discovery continue to exist as Django-backed pages."},
            {"title": "Backend isolated", "text": "The new runtime is contained under backend/ so the stack split is explicit and maintainable."},
        ],
        "checklist": [
            "Replace demo planning inputs with real stored application records.",
            "Replace demo user assumptions with real authentication.",
            "Add production storage and deployment settings for non-local environments.",
        ],
        "callout": {
            "title": "Migration note",
            "text": "This project now treats Django as the authoritative backend runtime going forward.",
        },
    },
    "discovery": {
        "nav_label": "Discovery",
        "eyebrow": "Epic 2",
        "headline": "Program discovery",
        "summary": "Browse available programs and add them to the shortlist before starting an application.",
        "badges": ["Browse", "Shortlist", "Start applying"],
        "callout": {"title": "Discovery flow", "text": "Discovery feeds the shortlist, which then feeds application creation."},
    },
    "applications": {
        "nav_label": "Applications",
        "eyebrow": "Epic 4",
        "headline": "Application workflow and status tracking",
        "summary": "Create application records, manage statuses, and move shortlisted programs into active work.",
        "badges": ["Shortlist", "Applications", "Progress"],
        "callout": {"title": "Track application", "text": "Applications are the core domain object behind milestones, tasks, and document mapping."},
    },
    "timeline": {
        "nav_label": "Timeline",
        "eyebrow": "Epic 4",
        "headline": "Milestones and tasks",
        "summary": "Track progress across milestones and mark tasks complete as the application moves forward.",
        "badges": ["Milestones", "Tasks", "Progress"],
        "callout": {"title": "Timeline", "text": "Milestone status is derived from task completion so the progress view stays consistent."},
    },
    "documents": {
        "nav_label": "Documents",
        "eyebrow": "Epic 5",
        "headline": "Document lifecycle management",
        "summary": "Upload documents, manage versions, and map them to application requirements.",
        "badges": ["Upload", "Versioning", "Mappings"],
        "callout": {"title": "Documents", "text": "Each document can keep multiple versions and be reused across applications."},
    },
    "planning": {
        "nav_label": "Planning",
        "eyebrow": "Epic 6",
        "headline": "AI planning assistant",
        "summary": "The React client consumes Django-served planning endpoints for requirements, plan generation, and calendar export.",
        "badges": ["Gemini", "Structured output", "iCal"],
        "callout": {"title": "Planning API", "text": "The Django backend preserves the existing planning API contract used by the frontend."},
    },
}


def build_nav() -> list[dict]:
    return [
        {"slug": "dashboard", "label": "Overview", "href": "/"},
        {"slug": "discovery", "label": "Discovery", "href": "/tabs/discovery"},
        {"slug": "applications", "label": "Applications", "href": "/tabs/applications"},
        {"slug": "timeline", "label": "Timeline", "href": "/tabs/timeline"},
        {"slug": "documents", "label": "Documents", "href": "/tabs/documents"},
        {"slug": "planning", "label": "Planning", "href": "http://127.0.0.1:5173/planning"},
    ]
