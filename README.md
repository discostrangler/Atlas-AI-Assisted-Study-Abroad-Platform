# Atlas Abroad Base App

This repository contains the **Intelligent Study-Abroad Planning & Tracking Platform** described in the project proposal and sprint documents.

## Chosen stack

- `SQLite` for local development (PostgreSQL for production)
- AI planning via Gemini API
- `Django` for the Python backend in the dedicated `backend/` folder
- `React` and `Vite` for the frontend in `frontend/`
- `Django templates` for server-rendered tracking pages and utility pages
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

Useful local URLs:

- Frontend: `http://127.0.0.1:5173`
- Planning page: `http://127.0.0.1:5173/planning`
- Django health check: `http://127.0.0.1:8000/healthz`
- Django tracking pages: `http://127.0.0.1:8000/tabs/applications`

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

The Django backend and React frontend now run as separate app surfaces. Tracking pages are server-rendered in Django, while the planning workflow lives in React and talks to Django-served `/api/planning/*` endpoints.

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
