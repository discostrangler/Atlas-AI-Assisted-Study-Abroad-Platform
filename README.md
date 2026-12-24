# Atlas | AI-Assisted Study-Abroad Platform

Atlas is a full-stack web application for managing the study-abroad process. Students discover and compare university programs, track applications and documents, and build personalized application plans. Recruiters manage program listings and review applicants, while administrators manage users and shared application requirements.

## Features

| Students | Recruiters | Administrators |
| --- | --- | --- |
| Profile-aware program discovery, shortlisting and side-by-side comparison | Create and edit program listings and admission requirements | View and manage user accounts and roles |
| Application status tracking, milestones, tasks and deadline alerts | Applicant inbox, applicant details, reviewer assignment and internal notes | Manage the program catalog |
| Document uploads, versioning and application-specific document requirements | Structured application review, scoring rubrics and admission decisions | Create, edit and reuse requirement templates |
| Offer and cost comparison, AI-assisted planning and calendar export | Dashboard summaries and application pipeline management | Account activation and access management |

### AI-assisted discovery and planning

Atlas integrates the Google Gemini API into three workflows:

- **Discovery:** Rank programs against a student's profile and preferences, explain recommendations and answer questions about the catalog.
- **Comparison:** Summarize trade-offs between shortlisted programs using their costs, eligibility, duration and other program attributes.
- **Planning:** Generate a personalized schedule from tracked applications, deadlines and outstanding requirements. Students can ask the assistant to revise the plan and export calendar events in iCalendar format.

Discovery and comparison also have deterministic fallbacks for when Gemini is unavailable. AI responses are validated and normalized before being returned to the frontend.

### Authentication and authorization

The application supports student and recruiter onboarding, password-based login and logout, and separate role-specific workspaces. Django handles password hashing and session authentication. Backend role checks enforce student, recruiter and administrator permissions independently of the frontend navigation. Ownership checks restrict access to another student's applications and to applications outside a recruiter's assigned programs.

## Architecture

```mermaid
flowchart LR
    U[Student / Recruiter / Admin] --> F[React + Vite SPA]
    F -->|JSON API + session| B[Django]
    B --> A[Accounts and authorization]
    B --> T[Application tracking]
    B --> P[AI planning]
    A --> D[(SQLite / PostgreSQL)]
    T --> D
    T --> S[Document storage]
    T --> G[Gemini API]
    P --> G
```

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router, Vite, JavaScript |
| Backend | Python, Django 6, Django ORM, JSON APIs |
| Database | SQLite for local development; PostgreSQL supported through `DATABASE_URL` (including Supabase-hosted Postgres) |
| AI | Google Gemini API, Pydantic |
| Testing | pytest, pytest-django, Vitest, React Testing Library |
| Deployment | Gunicorn, Azure App Service-compatible backend, Vercel SPA configuration |

The main application is split into the Django backend (`backend/`) and the React frontend (`frontend/`). The separate FastAPI implementation in `app/` is an earlier service and is not part of the current product or its test suite.

## Getting started

Prerequisites: Python 3.12 or later, Node.js and npm.

Clone the repository and install backend dependencies:

```bash
git clone https://github.com/discostrangler/Atlas-AI-Assisted-Study-Abroad-Platform.git
cd Atlas-AI-Assisted-Study-Abroad-Platform
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python backend/manage.py migrate
```

Optional: set the Gemini credentials in a local `.env` file at the repository root (or export them in your shell). Do not commit API keys.

```dotenv
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Without `DATABASE_URL`, Django uses a local SQLite database. Without a Gemini key, AI planning requires configuration, while discovery and comparison can use their non-AI fallback.

Start the backend:

```bash
python backend/manage.py runserver 127.0.0.1:8000
```

In a second terminal at the repository root, start the frontend:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) and create a student or recruiter account. The Vite development server proxies API and upload requests to Django at port 8000. The backend health check is available at [http://127.0.0.1:8000/healthz](http://127.0.0.1:8000/healthz).

### Optional demo data

Populate the local catalog and recruiter workflow with sample programs and applications:

```bash
python backend/manage.py seed_demo_data
python backend/manage.py seed_demo_interactions --recruiter-email demo.recruiter@atlas.demo
```

The second command creates two demo programs, seven student accounts and eleven applications. On a fresh local database, the seeded recruiter can sign in with `demo.recruiter@atlas.demo` and password `demopass123`. Use these credentials only for local development.

Re-running the command reuses seeded records but resets seeded application fields and recruiter rubric scores. The optional `--reset` flag removes previously seeded demo users and applications before reseeding.

## Automated testing

The repository includes backend and frontend regression tests covering authentication, role-based access, recruiter ownership, application decisions and rubrics, tracking services, planning endpoints, API error handling and React page behavior.

| Suite | Framework | Reported passing tests |
| --- | --- | ---: |
| Backend | pytest + pytest-django | 90 |
| Frontend | Vitest + React Testing Library | 19 |
| **Total** | | **109** |

These are the recorded results in [UNIT_TEST_REPORT.md](UNIT_TEST_REPORT.md), which also documents test coverage and limitations.

Run the backend suite against a local or dedicated test database (not a live database):

```bash
pip install -r requirements-dev.txt
pytest -v
```

Run the frontend suite:

```bash
cd frontend
npm ci
npm run test:ci
```

## Deployment

The repository includes a Gunicorn startup configuration for a Linux backend deployment and a Vercel rewrite configuration for client-side routing.

**Backend (Azure App Service or a compatible Python host):**

- Set `DJANGO_SECRET_KEY`, `DATABASE_URL` (PostgreSQL), `DEBUG=false`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and `FRONTEND_APP_URL` for the deployed environment.
- Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` server-side.
- Apply migrations with `python backend/manage.py migrate` before starting Gunicorn.
- Configure a persistent upload directory with `UPLOAD_DIR` and arrange production media serving.

```bash
gunicorn config.wsgi --chdir backend --timeout 120 --workers 1 --threads 2
```

**Frontend (Vercel or a compatible static host):**

- Use `frontend/` as the project root.
- Set `VITE_API_BASE_URL` to the deployed Django API origin.
- Build with `npm run build` and serve the generated `dist/` directory.

The current Django backend stores uploaded documents on the filesystem and generated plans in a process-local cache. Plan persistence across backend restarts and shared production media storage require additional configuration or implementation.

## Repository structure

```text
backend/
  apps/accounts/    Authentication, profiles, roles, recruiter workflows
  apps/tracking/    Programs, applications, documents, milestones, comparisons
  apps/planning/    Gemini-assisted planning and calendar export
  config/           Django configuration and routing
frontend/
  src/api/          API client and domain-specific requests
  src/pages/        Student, recruiter and administrator workspaces
  src/components/   Shared UI components
app/                Earlier FastAPI implementation
UNIT_TEST_REPORT.md Automated test results and coverage
```
