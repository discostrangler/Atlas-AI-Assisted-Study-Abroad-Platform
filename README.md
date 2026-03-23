# Atlas Abroad Base App

This repository contains a base web app shell for the **Intelligent Study-Abroad Planning & Tracking Platform** described in the project proposal and sprint documents.

## Chosen stack

- `Django` for the Python backend (REST API)
- `React` + Vite for the frontend
- `SQLite` for local development (PostgreSQL for production)
- AI planning via Gemini API

This is a deliberate base version:

- It looks like a product, not a wireframe.
- It includes tabs for all major documented features.
- It does **not** implement business logic, authentication, AI behavior, or persistence yet.

## Feature tabs included

- Overview
- Profile / access control
- Program discovery
- AI-assisted shortlist
- Program comparison
- Applications
- Timeline
- Documents
- Planning
- Alerts
- Offers
- Recruiter workspace
- Admin console

## Run locally

1. Create and activate a virtual environment.
2. Install dependencies:

```bash
pip install -r requirements.txt
```

If you want to run in-process route tests with FastAPI's `TestClient`, also install:

```bash
pip install -r requirements-dev.txt
```

3. Seed the database (first run):

```bash
python manage.py seed
```

4. Start the backend:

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

## AI planning setup

The planning workflow uses the Gemini API for structured plan generation.

1. Set environment variables:

```bash
export GEMINI_API_KEY=your_api_key_here
export GEMINI_MODEL=gemini-2.5-flash
```

2. Restart the FastAPI server after changing the variables.

## Azure deployment

This project is compatible with **Azure App Service** for Linux.

Recommended startup command:

```bash
gunicorn backend.wsgi:application
```

Recommended next backend additions:

- PostgreSQL for persistent storage
- Azure Blob Storage for documents
- Azure OpenAI for planning and recommendation features
- Azure App Service authentication or your chosen identity provider

## Current scope

The UI is intentionally static. Each page is a placeholder module that maps to the sprint backlog so the team can implement features incrementally without redesigning the app shell.
