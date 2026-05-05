# Unit test report

## Scope

Sprint deliverable: a deterministic, repeatable unit test suite covering the **Django backend** and **React + Vite frontend** that ship as the submitted product. The five recently-fixed risk areas (auth gate, recruiter ownership, decision reviewer assignment, friendly Gemini upstream-busy mapping, and the demo seeder) are all locked down by tests in this suite.

Out of scope:

- The FastAPI service in `app/` is not part of the submitted product right now.
- The legacy `login_setup/` module is excluded from collection (flagged for deletion).
- End-to-end browser tests (Playwright/Cypress).
- Coverage thresholds — collected as numbers but not gated.

## Tools

| Layer | Tools |
|---|---|
| Backend | `pytest`, `pytest-django`, `pytest-cov` |
| Frontend | `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` |

## Test database safety

- **Local default:** Django falls back to its in-process SQLite (`backend/db.sqlite3`); pytest-django creates a per-run test DB for isolation.
- **CI:** override `DJANGO_DATABASE_URL=postgres://...` to a dedicated Postgres test instance.
- **Hard guard:** `conftest.py` at repo root inspects `settings.DATABASES['default']` after Django boots and raises `RuntimeError` if `HOST` or `NAME` contains `"supabase"` or `"pooler.supabase.com"`. The suite refuses to run against live Supabase even if the env is misconfigured.

## Backend test files

| File | Cases | Covers |
|---|---:|---|
| `backend/apps/accounts/tests/test_smoke.py` | 1 | end-to-end smoke (pytest-django + ORM + test DB lifecycle) |
| `backend/apps/accounts/tests/test_api_login.py` | 8 | valid login, wrong password (401), unknown user (404), deactivated (403), unusable-password gate when `ALLOW_FIRST_LOGIN_CLAIM=False`, claim path when flag is True, missing-password 400, missing-identifier 400 |
| `backend/apps/accounts/tests/test_recruiter_decision.py` | 11 | anon 401, student 403, recruiter owner 200, reviewer assigned to acting recruiter, cross-recruiter 403, admin 200, admin preserves existing reviewer, admin keeps `None` reviewer when none, invalid decision 400, unknown app 404, GET → 405 |
| `backend/apps/accounts/tests/test_recruiter_rubric.py` | 11 | anon 401, student 403, owner GET empty, owner PUT, replace-not-append semantics, cross-recruiter GET/PUT 403, missing rows → 400, score out of range → 400, duplicate keys → 400, unknown app 404 |
| `backend/apps/accounts/tests/test_role_gating.py` | 24 | parametrized matrix: 5 recruiter endpoints + 1 admin endpoint × {anon, student, recruiter, admin} |
| `backend/apps/accounts/tests/test_seed_demo_interactions.py` | 4 | first run creates expected counts (2 programs / 11 applications), second run does not duplicate counts, second run refreshes seeded application fields, second run replaces that recruiter's rubric rows |
| `backend/apps/tracking/tests/test_services.py` | 10 | `set_application_recruiter_decision`: status+outcome write, `reviewer=None` preserves existing, `reviewer=user` updates, invalid raises, missing returns None; `create_application` happy + duplicate + unknown program; shortlist add/remove + idempotent + unknown program |
| `backend/apps/tracking/tests/test_ai_common.py` | 9 | `friendly_ai_generation_error`: 7 busy markers (UNAVAILABLE, RESOURCE_EXHAUSTED, 429, 503, "high demand", "overloaded", "rate limit") map to friendly 503; unrelated error keeps 502 + raw detail; empty stays 502 |
| `backend/apps/tracking/tests/test_api_tracking.py` | 7 | applications overview (200 student / 401 anon), application detail (200 owner / 404 other student), timeline overview, programs list, shortlist add+remove |
| `backend/apps/planning/tests/test_api_planning.py` | 5 | planning overview (200 student / 401 anon / 403 recruiter), `/api/planning/current` 404 when no plan saved, ICS export returns calendar |

**Backend total: 90 tests.**

## Frontend test files

| File | Cases | Covers |
|---|---:|---|
| `frontend/src/api/__tests__/httpClient.test.js` | 7 | 200 → JSON, 204 → null, 401/403/500/422 throws with detail; friendly Gemini 503 detail surfaces unchanged through fetchJson |
| `frontend/src/pages/__tests__/AuthPage.test.jsx` | 5 | renders submit + email + password fields, empty password blocks submit, successful login calls `onAuthenticated`, 401 shows backend message, 403 deactivated shows backend message |
| `frontend/src/pages/__tests__/RecruiterInboxPage.test.jsx` | 4 | empty-state copy, populated rows render applicant names, `Unassigned` reviewer label, error banner when API fails |
| `frontend/src/pages/__tests__/PlanningPage.test.jsx` | 3 | overview→profile-name flow, no-applications empty state, friendly Gemini-busy 503 surfaces from `/api/planning/assistant` into the user-visible error banner |

**Frontend total: 19 tests.**

## Commands

```bash
# Backend
source .venv/bin/activate
pip install -r requirements-dev.txt
pytest -v
# Optional: pytest --cov=backend/apps --cov-report=term-missing

# Frontend
cd frontend
npm install
npm test -- --run
```

## Final results

```
Backend:   90 passed in ~67s
Frontend:  19 passed in ~1.3s
```

Backend coverage on `backend/apps` (informational, not gated): **43%**. The bulk of the uncovered surface is the AI/Gemini generation code paths (`tracking/discovery_ai.py`, `tracking/compare_ai.py`, the deeper bits of `planning/services.py`) and the recruiter team-invite / api-keys settings views — all out of P0 scope.

## Known limitations

1. **No FastAPI tests.** Per scope cut.
2. **Coverage gates are off.** Numbers are collected but `--cov-fail-under` is not enforced. Add later once the suite is stable.
3. **No Playwright / browser-level checks.** UI assertions stop at the rendered DOM via Testing Library.
4. **`PlanningPage.jsx` defines its own `fetchJson` instead of importing the shared one** in `frontend/src/api/httpClient.js`. Tests work around it by mocking global `fetch`. A small refactor would let both paths share one mockable seam.
5. **Spec said `RecruiterApplicationsPage.jsx`** — that file does not exist in the codebase. Tests target the closest analog: `RecruiterInboxPage.jsx` (the recruiter's applications inbox).
6. **One JSDOM/RTL ambiguity in AuthPage:** the page renders two buttons with the visible text "Log In" (mode switcher tab + form submit). Tests filter by `type="submit"` to disambiguate.
7. **`pytest --cov` is collected via `pytest-cov`** — installed by the test author for coverage numbers but not added to `requirements-dev.txt` (kept lean per the brief; add later if CI wants thresholds).

## Next steps

| Priority | Item |
|---|---|
| **P1** | Wire backend + frontend test jobs into GitHub Actions; require both green for `main` merges. Use a Postgres service container so tests run against the production-like DB engine. |
| **P1** | Refactor `PlanningPage.jsx` to use the shared `httpClient.fetchJson` so its tests don't need to mock global `fetch`. |
| **P2** | Once the suite is stable for a few weeks, add coverage thresholds (start at 60% backend, 40% frontend, lift over time). |
| **P2** | Add tests for `recruiter_application_update.py` (PATCH application — status, reviewer, internal notes), the dashboard summary serializer, and the recruiter settings (notifications, branding, team invites, api-keys). |
| **P3** | Introduce `factory-boy` (`UserFactory`, `ProgramFactory`, `ApplicationFactory`) once test count grows past ~30 fixtures. |
| **P3** | Add Playwright happy-path coverage for the 3 user journeys: student onboarding → discovery → application; recruiter inbox → assign reviewer → decide; admin user list → role change. |
| **P3** | Delete the `login_setup/` module + its test and remove the `norecursedirs` exclusion. |
