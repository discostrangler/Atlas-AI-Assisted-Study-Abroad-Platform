from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.planning_service import (
    PlanningConfigError,
    PlanningGenerationError,
    build_planning_overview,
    export_plan_ical,
    generate_personalized_plan,
)

from app.core.config import settings
from app.core.exceptions import AppError, NotFoundError
from app.core.logging import get_logger, setup_logging
from app.db import get_db, init_db
from app.api.deps import get_current_user_id
from app.routers.onboarding import router as onboarding_router
from app.routers.users import router as users_router
from app.services.planning_store_service import (
    append_assistant_messages,
    persist_plan_revision,
    save_plan_customization,
    serialize_current_plan,
)
from sqlalchemy.ext.asyncio import AsyncSession

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR.parent / ".env")

APP_NAME = settings.app_name
APP_TAGLINE = "Intelligent Study-Abroad Planning & Tracking Platform"
logger = get_logger(__name__)

PAGES: dict[str, dict] = {
    "dashboard": {
        "nav_label": "Overview",
        "eyebrow": "Project Base Shell",
        "headline": "A polished foundation for the study-abroad planning platform",
        "summary": (
            "This starter app turns the sprint documents into a navigable product shell. "
            "Every major module has a visible tab, placeholder states, and room for backend "
            "logic, persistence, and AI workflows later."
        ),
        "badges": [
            "Azure-ready Python backend",
            "No business logic implemented",
            "UI shell only",
        ],
        "metrics": [
            {"value": "12", "label": "placeholder modules"},
            {"value": "3", "label": "supported user roles"},
            {"value": "7", "label": "epics represented"},
        ],
        "cards": [
            {
                "title": "Student flow scaffolded",
                "text": "Profile, discovery, shortlist, comparison, applications, documents, planning, and offers all have dedicated shells.",
            },
            {
                "title": "Recruiter space reserved",
                "text": "University profile management and program maintenance are mapped into a separate recruiter workspace view.",
            },
            {
                "title": "Admin controls outlined",
                "text": "Role management, requirement templates, and governance placeholders are present without any implementation yet.",
            },
            {
                "title": "Safe base for sprint development",
                "text": "Routing, templates, and styling are in place so the team can add APIs, auth, and database work incrementally.",
            },
        ],
        "checklist": [
            "Map each placeholder module to a real API route and data model.",
            "Add authentication and role-based access before feature logic.",
            "Replace static cards with live data from the Python backend.",
            "Introduce persistence for profiles, programs, applications, and documents.",
        ],
        "callout": {
            "title": "Suggested stack for the real build",
            "text": (
                "Keep FastAPI as the backend, add PostgreSQL for storage, and either continue "
                "with server-rendered templates or swap the shell to React later once the API contracts settle."
            ),
        },
    },
    "profile-access": {
        "nav_label": "Profile",
        "eyebrow": "Epic 1",
        "headline": "Onboarding and access control",
        "summary": (
            "Placeholder workspace for student profile creation, recruiter identity setup, and admin-managed role assignment."
        ),
        "badges": ["Student applicant", "University recruiter", "Admin"],
        "metrics": [
            {"value": "RBAC", "label": "planned access layer"},
            {"value": "Profile", "label": "student defaults"},
            {"value": "Trust", "label": "recruiter identity"},
        ],
        "cards": [
            {
                "title": "Student profile form",
                "text": "Academic background, budget, goals, and intake-term capture will live here once forms and validation are added.",
            },
            {
                "title": "Role-based navigation",
                "text": "This shell already separates student, recruiter, and admin concerns so restricted routes can be enforced later.",
            },
            {
                "title": "Recruiter university profile",
                "text": "A reserved area for institution details, trusted program publishing, and profile edits.",
            },
        ],
        "checklist": [
            "Add authentication provider integration.",
            "Persist user roles and profile defaults.",
            "Gate routes and UI by permissions.",
            "Define required fields and validation rules.",
        ],
        "callout": {
            "title": "Current state",
            "text": "Visual placeholders only. No login, authorization, or profile persistence is active.",
        },
    },
    "discovery": {
        "nav_label": "Discovery",
        "eyebrow": "Epic 2",
        "headline": "Program catalog and discovery",
        "summary": (
            "A base page for destination exploration, filter controls, and recruiter-maintained program detail pages."
        ),
        "badges": ["Browse", "Filter", "Inspect"],
        "metrics": [
            {"value": "Country", "label": "filter group"},
            {"value": "Major", "label": "filter group"},
            {"value": "Deadline", "label": "detail signal"},
        ],
        "cards": [
            {
                "title": "Search and filters",
                "text": "Reserved for country, major, tuition, ranking, and intake filters that narrow the program list.",
            },
            {
                "title": "Program cards",
                "text": "List components are styled and ready for real program records from the backend.",
            },
            {
                "title": "Program details",
                "text": "A detail view section is planned for requirements, deadlines, duration, and fee information.",
            },
        ],
        "checklist": [
            "Define the program schema.",
            "Load program records from the backend.",
            "Implement filter query parameters.",
            "Support recruiter-side program updates and change history.",
        ],
        "callout": {
            "title": "Design intent",
            "text": "This layout favors a visual catalog experience first so the team can plug in search and filtering without redesigning the page shell.",
        },
    },
    "shortlist": {
        "nav_label": "Shortlist",
        "eyebrow": "Epic 3",
        "headline": "AI-assisted shortlisting",
        "summary": (
            "A placeholder for ranked recommendations, fit summaries, manual mode, and shortlist actions tied to the student profile."
        ),
        "badges": ["Recommendations", "Fit summary", "Manual mode"],
        "metrics": [
            {"value": "Ranked", "label": "planned recommendations"},
            {"value": "2-3", "label": "fit signals per program"},
            {"value": "Manual", "label": "fallback browsing"},
        ],
        "cards": [
            {
                "title": "Recommendation rail",
                "text": "This panel is reserved for AI-ranked programs with short explanations tied to budget, ranking, location, and deadlines.",
            },
            {
                "title": "Constraint handling",
                "text": "Hard constraints and preference mismatches will be flagged clearly when recommendation logic is added.",
            },
            {
                "title": "Shortlist controls",
                "text": "Add, remove, and mark-shortlisted actions are represented visually but not wired yet.",
            },
        ],
        "checklist": [
            "Define recommendation inputs from the student profile.",
            "Separate hard constraints from soft preferences.",
            "Implement ranked results and explanation generation.",
            "Support manual browsing without recommendations.",
        ],
        "callout": {
            "title": "Current state",
            "text": "The page communicates the future AI workflow, but no model calls or recommendation logic exist yet.",
        },
    },
    "compare": {
        "nav_label": "Compare",
        "eyebrow": "Epic 3",
        "headline": "Shortlisted program comparison",
        "summary": (
            "A side-by-side comparison shell for fees, requirements, duration, and deadline tradeoffs across shortlisted programs."
        ),
        "badges": ["Side-by-side", "Decision support", "Student-only"],
        "metrics": [
            {"value": "Fees", "label": "comparison column"},
            {"value": "Deadlines", "label": "comparison column"},
            {"value": "Requirements", "label": "comparison column"},
        ],
        "cards": [
            {
                "title": "Comparison board",
                "text": "The layout is ready for a multi-column board that highlights important differences between shortlisted options.",
            },
            {
                "title": "Dynamic set controls",
                "text": "UI placeholders are included for adding or removing programs from the comparison set.",
            },
            {
                "title": "Decision framing",
                "text": "Designed to support cost, timing, and eligibility tradeoffs without crowding the interface.",
            },
        ],
        "checklist": [
            "Define the max comparison count.",
            "Normalize comparison fields across programs.",
            "Persist the user's selected comparison set.",
            "Highlight the most important differences visually.",
        ],
        "callout": {
            "title": "Why this page matters",
            "text": "Comparison is a distinct workflow from discovery, so it gets its own tab instead of being buried inside a program card.",
        },
    },
    "applications": {
        "nav_label": "Applications",
        "eyebrow": "Epic 4",
        "headline": "Application workflow and status tracking",
        "summary": (
            "A base workspace for creating application records, assigning default statuses, and tracking progress by program."
        ),
        "badges": ["Application records", "Progress", "Milestones"],
        "metrics": [
            {"value": "Not started", "label": "default status"},
            {"value": "Requirements", "label": "default milestone"},
            {"value": "Decision", "label": "end state"},
        ],
        "cards": [
            {
                "title": "Application list",
                "text": "Reserved for the student's active applications, their states, and top-level progress markers.",
            },
            {
                "title": "Start application action",
                "text": "The visual CTA is in place for converting a shortlisted program into an application record.",
            },
            {
                "title": "Workflow context",
                "text": "Status, tasks, and per-program milestones will be connected here once persistence is added.",
            },
        ],
        "checklist": [
            "Create an application data model.",
            "Generate default milestone templates.",
            "Store program-linked application records.",
            "Track progress updates over time.",
        ],
        "callout": {
            "title": "Implementation note",
            "text": "Treat application records as the core domain object for downstream milestones, documents, offers, and alerts.",
        },
    },
    "timeline": {
        "nav_label": "Timeline",
        "eyebrow": "Epic 4",
        "headline": "Milestones, tasks, and deadline visibility",
        "summary": (
            "A timeline shell for stage-based progress, deadline highlighting, and completion tracking across each application."
        ),
        "badges": ["Upcoming", "Overdue", "Progress"],
        "metrics": [
            {"value": "7 days", "label": "example warning window"},
            {"value": "Tasks", "label": "completion units"},
            {"value": "Stages", "label": "timeline view"},
        ],
        "cards": [
            {
                "title": "Visual timeline",
                "text": "A vertical milestone layout is ready for requirements, submission, decision, and follow-up checkpoints.",
            },
            {
                "title": "Task completion",
                "text": "Progress indicators are represented in the interface so real task completion can slot in later.",
            },
            {
                "title": "Deadline emphasis",
                "text": "Near and overdue states already have visual treatments prepared in the theme.",
            },
        ],
        "checklist": [
            "Define task and milestone completion rules.",
            "Persist status updates per application.",
            "Highlight approaching and overdue deadlines.",
            "Sync timeline state with planning and alerts.",
        ],
        "callout": {
            "title": "Current state",
            "text": "The interaction model is shown, but the timeline is static and illustrative only.",
        },
    },
    "documents": {
        "nav_label": "Documents",
        "eyebrow": "Epic 5",
        "headline": "Document lifecycle management",
        "summary": (
            "A dedicated shell for document uploads, version history, application mappings, and missing-item flags."
        ),
        "badges": ["Upload", "Versioning", "Mapping"],
        "metrics": [
            {"value": "CV", "label": "document type"},
            {"value": "SOP", "label": "document type"},
            {"value": "Latest", "label": "version marker"},
        ],
        "cards": [
            {
                "title": "Upload drawer",
                "text": "Reserved for file uploads with validation rules around types, sizes, and labels.",
            },
            {
                "title": "Version history",
                "text": "The page is structured for a latest-version marker and a scrollable document history per type.",
            },
            {
                "title": "Application mapping",
                "text": "Each application will eventually show which documents are attached and what is still missing.",
            },
        ],
        "checklist": [
            "Choose storage strategy for files.",
            "Track document metadata and versions.",
            "Map documents to application requirements.",
            "Flag missing or outdated files clearly.",
        ],
        "callout": {
            "title": "Azure note",
            "text": "Use blob storage for actual file handling later instead of storing uploads on the app server filesystem.",
        },
    },
    "planning": {
        "nav_label": "Planning",
        "eyebrow": "Epic 6",
        "headline": "Personalized planning assistant",
        "summary": (
            "A placeholder for generated plans, milestone recalculation, and preference-aware pacing recommendations."
        ),
        "badges": ["Generated plan", "Replanning", "Preference-aware"],
        "metrics": [
            {"value": "Per app", "label": "plan coverage"},
            {"value": "Dynamic", "label": "recalculation target"},
            {"value": "Guided", "label": "next-step framing"},
        ],
        "cards": [
            {
                "title": "Plan canvas",
                "text": "The main canvas is reserved for milestone sequences and generated next actions across applications.",
            },
            {
                "title": "Preference inputs",
                "text": "Budget, target term, and pacing assumptions are represented so a planning engine can be wired later.",
            },
            {
                "title": "Explanation panel",
                "text": "This area is designed for transparent reasoning instead of opaque recommendations.",
            },
        ],
        "checklist": [
            "Define planning inputs and outputs.",
            "Generate milestone schedules per application.",
            "Allow plan regeneration on preference changes.",
            "Keep explanations short and inspectable.",
        ],
        "callout": {
            "title": "Architecture suggestion",
            "text": "Implement the planner behind a service boundary so you can iterate on rules and AI logic without redesigning the UI.",
        },
    },
    "alerts": {
        "nav_label": "Alerts",
        "eyebrow": "Epic 6",
        "headline": "Deadline alerts and calendar readiness",
        "summary": (
            "A base page for upcoming deadline alerts, overdue warnings, stalled-progress signals, and future calendar export."
        ),
        "badges": ["Upcoming", "Overdue", "Calendar export"],
        "metrics": [
            {"value": "Alert", "label": "dashboard card"},
            {"value": "Risk", "label": "stalled state"},
            {"value": "ICS", "label": "future export format"},
        ],
        "cards": [
            {
                "title": "Alert feed",
                "text": "Styled feed items are ready for threshold-based deadline notifications and risk highlights.",
            },
            {
                "title": "Risk panel",
                "text": "A dedicated space exists for stalled-progress explanations and suggested next steps.",
            },
            {
                "title": "Calendar block",
                "text": "The footer section reserves room for ICS export or third-party calendar syncing later.",
            },
        ],
        "checklist": [
            "Define alert thresholds and risk rules.",
            "Drive the feed from milestone data.",
            "Surface overdue and upcoming deadlines consistently.",
            "Add calendar export once the timeline is stable.",
        ],
        "callout": {
            "title": "Product constraint",
            "text": "Alerts should be useful without becoming noisy, so threshold rules need to be explicit and conservative.",
        },
    },
    "offers": {
        "nav_label": "Offers",
        "eyebrow": "Epic 7",
        "headline": "Offer tracking and cost comparison",
        "summary": (
            "A placeholder view for recording decisions, comparing tuition and living costs, and supporting final enrollment choices."
        ),
        "badges": ["Accepted", "Pending", "Rejected"],
        "metrics": [
            {"value": "Tuition", "label": "cost input"},
            {"value": "Living", "label": "cost input"},
            {"value": "Status", "label": "decision field"},
        ],
        "cards": [
            {
                "title": "Offer register",
                "text": "Reserved for storing and displaying decisions linked to each application record.",
            },
            {
                "title": "Cost comparison",
                "text": "The layout is ready for total-cost estimates across multiple offers without crowding the user.",
            },
            {
                "title": "Decision support",
                "text": "This area will eventually highlight scholarships, affordability, and outcome tradeoffs.",
            },
        ],
        "checklist": [
            "Model offer status and metadata.",
            "Capture tuition and living cost estimates.",
            "Connect offer records to applications.",
            "Build comparison views once data is available.",
        ],
        "callout": {
            "title": "Current state",
            "text": "The page is intentionally present now so later sprint work lands in a stable navigation structure.",
        },
    },
    "recruiter": {
        "nav_label": "Recruiter",
        "eyebrow": "Role Workspace",
        "headline": "University recruiter workspace",
        "summary": (
            "A dedicated portal shell for recruiter-managed university profiles, program details, deadlines, and announcements."
        ),
        "badges": ["Institution profile", "Program updates", "Trusted source"],
        "metrics": [
            {"value": "Profile", "label": "institution data"},
            {"value": "Programs", "label": "managed records"},
            {"value": "History", "label": "planned audit trail"},
        ],
        "cards": [
            {
                "title": "University profile",
                "text": "A clean area is reserved for institution identity, location, and descriptive content.",
            },
            {
                "title": "Program editing",
                "text": "Recruiter-owned update flows for program details and deadlines will attach here.",
            },
            {
                "title": "Publishing trust",
                "text": "The workspace is separated from student pages so verified-source content can be clearly maintained.",
            },
        ],
        "checklist": [
            "Define recruiter permissions.",
            "Persist university and program records.",
            "Track change history for edits.",
            "Add recruiter-facing validation workflows.",
        ],
        "callout": {
            "title": "Separation of concerns",
            "text": "Keeping recruiter operations on a dedicated tab makes later role-based access simpler and less error-prone.",
        },
    },
    "admin": {
        "nav_label": "Admin",
        "eyebrow": "Role Workspace",
        "headline": "Admin console and platform governance",
        "summary": (
            "A reserved console for role assignment, template management, program governance, and operational visibility."
        ),
        "badges": ["User roles", "Templates", "Governance"],
        "metrics": [
            {"value": "Users", "label": "managed identities"},
            {"value": "Templates", "label": "requirements schema"},
            {"value": "Logs", "label": "operational trail"},
        ],
        "cards": [
            {
                "title": "Role controls",
                "text": "The admin shell is ready for assigning student, recruiter, and admin permissions.",
            },
            {
                "title": "Requirement templates",
                "text": "A dedicated slot is reserved for reusable document and milestone templates across programs.",
            },
            {
                "title": "Operations visibility",
                "text": "System-wide metrics, logs, and governance actions can be introduced here later without navigation churn.",
            },
        ],
        "checklist": [
            "Implement role and permission management.",
            "Create reusable requirement templates.",
            "Add audit trails and admin activity logs.",
            "Define moderation and governance workflows.",
        ],
        "callout": {
            "title": "Why this is separate",
            "text": "Admin tooling should not be mixed into recruiter or student UI because those permissions and risks are fundamentally different.",
        },
    },
}


def build_nav() -> list[dict]:
    nav = []
    for slug, page in PAGES.items():
        if slug in ("shortlist", "timeline"):
            continue
        nav.append(
            {
                "slug": slug,
                "label": page["nav_label"],
                "href": "/" if slug == "dashboard" else f"/tabs/{slug}",
            }
        )
    return nav


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging("DEBUG" if settings.debug else "INFO")
    import app.models  # noqa: F401 - ensure tables are registered

    await init_db()
    logger.info("Application startup complete")
    yield
    logger.info("Application shutdown")


def _app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    status = 404 if isinstance(exc, NotFoundError) else 400
    return JSONResponse(
        status_code=status,
        content={"code": exc.code, "message": exc.message, "detail": None},
    )


app = FastAPI(title=APP_NAME, lifespan=lifespan)
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:5174",
        "http://localhost:5174",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)
app.add_exception_handler(NotFoundError, _app_error_handler)
app.add_exception_handler(AppError, _app_error_handler)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))

# Include Track Application routes
from app.routers import track
from app.routers.auth import router as auth_router

app.include_router(track.router)
app.include_router(onboarding_router)
app.include_router(users_router)
app.include_router(auth_router, prefix="/auth")


class PlanningRequest(BaseModel):
    application_id: str
    pace: str = "balanced"
    regenerate: bool = False


class PlanningSaveRequest(BaseModel):
    application_id: str
    pace: str = "balanced"
    plan_items: list[dict]


class PlanningAssistantRequest(BaseModel):
    application_id: str
    pace: str = "balanced"
    question: str
    plan_items: list[dict] = []


def render_page(request: Request, slug: str) -> HTMLResponse:
    page = PAGES[slug]
    nav = build_nav()
    return templates.TemplateResponse(
        request,
        "page.html",
        {
            "app_name": APP_NAME,
            "app_tagline": APP_TAGLINE,
            "page": page,
            "page_slug": slug,
            "nav": nav,
            "feature_pages": [item for item in nav if item["slug"] != "dashboard"],
        },
    )


@app.get("/", response_class=HTMLResponse)
async def home(request: Request) -> HTMLResponse:
    return render_page(request, "dashboard")


@app.get("/tabs/{slug}", response_class=HTMLResponse)
async def tab_page(request: Request, slug: str) -> HTMLResponse:
    if slug not in PAGES or slug == "dashboard":
        raise HTTPException(status_code=404, detail="Page not found")
    return render_page(request, slug)


@app.get("/healthz")
async def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/planning/overview")
async def planning_overview() -> dict:
    return build_planning_overview()


@app.post("/api/planning/generate")
async def generate_plan(
    payload: PlanningRequest,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
) -> dict:
    try:
        generated = generate_personalized_plan(
            payload.application_id,
            payload.pace,
            use_cache=not payload.regenerate,
        )
        return await persist_plan_revision(
            session,
            user_id=user_id,
            plan_payload=generated,
            source="generated",
        )
    except PlanningConfigError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except PlanningGenerationError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except KeyError as error:
        raise HTTPException(
            status_code=404, detail=f"Planning resource not found: {error.args[0]}"
        ) from error


@app.get("/api/planning/current")
async def current_plan(
    application_id: str,
    pace: str = "balanced",
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
) -> dict:
    plan = await serialize_current_plan(session, user_id, application_id, pace)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan


@app.post("/api/planning/save")
async def save_plan(
    payload: PlanningSaveRequest,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
) -> dict:
    try:
        return await save_plan_customization(
            session,
            user_id=user_id,
            application_ref=payload.application_id,
            pace_key=payload.pace,
            plan_items=payload.plan_items,
        )
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error.args[0])) from error


@app.post("/api/planning/assistant")
async def planning_assistant(
    payload: PlanningAssistantRequest,
    session: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
) -> dict:
    try:
        current = await serialize_current_plan(
            session, user_id, payload.application_id, payload.pace
        )
        if not current:
            raise KeyError("Plan not found")

        reply = (
            "Stored your planning note. The current backend persists the assistant exchange "
            "and keeps your latest saved plan revision. Save your draft changes if you want "
            "the edited plan items themselves persisted as a new revision."
        )
        persisted = await append_assistant_messages(
            session,
            user_id=user_id,
            application_ref=payload.application_id,
            pace_key=payload.pace,
            question=payload.question,
            reply=reply,
            plan_changes=[],
        )
        return {
            "reply": reply,
            "plan_changes": [],
            "assistant_messages": persisted.get("assistant_messages", []),
        }
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error.args[0])) from error


@app.get("/api/planning/export.ics")
async def export_plan(application_id: str, pace: str = "balanced") -> Response:
    try:
        ical_payload = export_plan_ical(application_id, pace)
    except PlanningConfigError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except PlanningGenerationError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except KeyError as error:
        raise HTTPException(
            status_code=404, detail=f"Planning resource not found: {error.args[0]}"
        ) from error

    filename = f"{application_id}-{pace}-plan.ics"
    return Response(
        content=ical_payload,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
