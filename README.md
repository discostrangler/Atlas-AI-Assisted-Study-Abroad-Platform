# Atlas Abroad Base App

This repository contains the **Intelligent Study-Abroad Planning & Tracking Platform** described in the project proposal and sprint documents.

## Chosen stack

- `SQLite` for local development (PostgreSQL for production)
- AI planning via Gemini API
- `Django` serves the JSON API in `backend/` (no server-rendered pages — all UI lives in the SPA)
- `React` and `Vite` for the single-page frontend in `frontend/`; the Vite dev server proxies `/api/*` to Django on port 8000
- `Gemini` for AI-backed planning generation
- `gunicorn` for deployment

Current implementation:

- It looks like a product, not a wireframe.
- It includes a dedicated Django backend in `backend/` and a separate React frontend in `frontend/`.
- It implements study-abroad tracking flows, planning APIs, and local SQLite-backed demo data.
- It still uses demo data and a demo user instead of real authentication and production persistence.

## Feature areas included

- Overview
- Discovery
- Applications
- Timeline
- Documents
- Planning

## Run locally

1. Create and activate a virtual environment.
2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Apply Django migrations:

```bash
python backend/manage.py migrate
```

4. Start the Django backend:

```bash
python manage.py seed
```

4. Start the backend:
python backend/manage.py runserver 127.0.0.1:8000
```

Or use the run script:

```bash
./scripts/run.sh
```

Or manually:

```bash
python manage.py runserver 127.0.0.1:8000
```

5. Start the frontend (in another terminal):

```bash
cd frontend && npm install && npm run dev
```

6. Open `http://127.0.0.1:5173` (frontend proxies `/api` to backend on port 8000)
5. Start the React frontend:

```bash
cd frontend
npm run dev
```

6. Open `http://127.0.0.1:5173`

Useful local URLs (all rendered by the SPA — Django only serves `/api/*` and `/healthz`):

- Frontend root: `http://127.0.0.1:5173/`
- Discovery: `http://127.0.0.1:5173/discovery`
- Applications: `http://127.0.0.1:5173/applications`
- Planning: `http://127.0.0.1:5173/planning`
- Profile: `http://127.0.0.1:5173/profile`
- Recruiter inbox: `http://127.0.0.1:5173/inbox`
- Django health check: `http://127.0.0.1:8000/healthz`

In production the login endpoint refuses to sign in seeded accounts that ship with no usable password (e.g. `admin@atlas.local`). For local dev, set `ALLOW_FIRST_LOGIN_CLAIM=true` to opt back into the original "first login claims a password" behavior.

## AI planning setup

The planning workflow uses the Gemini API for structured plan generation.

1. Set environment variables:

```bash
export GEMINI_API_KEY=your_api_key_here
export GEMINI_MODEL=gemini-2.5-flash
```

2. Restart the Django backend after changing the variables.

## Azure deployment

This project is compatible with **Azure App Service** for Linux.

Recommended startup command:

```bash
gunicorn backend.wsgi:application
gunicorn config.wsgi --chdir backend
```

Recommended next backend additions:

- PostgreSQL for persistent storage
- Object storage for uploaded documents
- Real authentication and per-user records
- Planning inputs sourced from stored applications instead of seeded fixtures

## Current scope

Django and the React SPA run as separate processes. Django exposes only the JSON API (`/api/*`) and `/healthz`; the Vite SPA owns all frontend routing (Overview, Discovery, Applications, Timeline, Documents, Planning, Recruiter, Admin) and calls the Django API through the dev-server proxy.

## Demo data seeder

To populate the recruiter inbox + student pipeline with realistic state:

```bash
python backend/manage.py seed_demo_interactions --recruiter-email <recruiter@example.com>
```

This creates two demo programs, seven `@atlas.demo` students, and eleven applications spanning every pipeline status. The shared password for all seeded users is `demopass123`.

Re-running the command is **idempotent on row counts** — programs/students/applications/users are reused via `get_or_create`, so no duplicates appear. However it is **refresh-based on field values**: each run resets the seeded applications' `status`, `decision_outcome`, `internal_notes`, `reviewer`, `applicant_snapshot`, and that recruiter's rubric rows back to the canonical seed values. Any recruiter edits made through the UI on those seeded apps will be overwritten on the next seed.

Pass `--reset` to delete the `@atlas.demo` users (and their applications) before re-seeding.

## FastAPI + Supabase bootstrap

The `app/` FastAPI service can now be pointed at Supabase Postgres and Supabase Storage.

Recommended environment values:

```bash
DATABASE_URL=postgresql+asyncpg://...
AUTO_CREATE_SCHEMA=false
STORAGE_BACKEND=supabase
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SECRET_KEY=<server-only key>
SUPABASE_STORAGE_BUCKET=documents
```

Then apply schema and seed demo data:

```bash
python -m app.bootstrap
```
