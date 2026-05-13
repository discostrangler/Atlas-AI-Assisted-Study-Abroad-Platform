# UI snappiness — optimistic updates

After every mutation button (PATCH/POST/DELETE), the page used to:

1. Block on the network round trip.
2. Refetch the whole list (often >1 endpoint).
3. Re-render.

That meant 2–3 sequential round trips for every click. This doc records the pattern we're moving every button to, and the audit of which buttons have been migrated.

## The pattern

```jsx
async function action(id, value) {
  const snapshot = state;                // 1. capture for rollback
  setState(applyChangeLocally(state));   // 2. update UI immediately
  try {
    await api.mutate(id, value);         // 3. fire request in background
  } catch (e) {
    setState(snapshot);                  // 4. revert on failure
    setError(e.message);
  }
}
```

For POSTs whose response carries a server-generated id we splice the returned row into local state instead of refetching:

```jsx
const created = await api.create(payload);
setRows(prev => [...prev, created.row]);
```

Status banners ("Saving…", "Saved.", "User #N deactivated.") were removed. Errors still surface; success is implied by the UI already being in the new state.

## Login & calendar feed

- `/api/auth/login` now returns the full user profile inline, so the frontend skips the follow-up `/api/auth/me` call after a successful login.
- `/api/calendar/feed-rotate` now returns the full `{feed_url, webcal_url, token}` shape, so the frontend skips the follow-up `/api/calendar/feed-url` GET.

## Migrated pages

### Student
- App.jsx — `toggleShortlist` (was triggering a full `getPrograms + getApplicationsOverview` refresh).
- ApplicationsPage — status dropdown, shortlist add/remove, document rename, document unmap, version delete.

### Recruiter
- RecruiterInboxPage — bulk reviewer-assign now patches local rows from PATCH response.
- RecruiterMyListingsPage — archive listing.
- RecruiterApplicantDetailPage — already used response-data updates (no change required).
- RecruiterSettingsPage — branding save, notifications save, invite, remove invite, rotate api key, revoke api key all update local state without follow-up refetch.

### Admin
- AdminUsersPage — activate/deactivate/save/hard-delete.
- ProgramsPage — create/edit/activate/deactivate/hard-delete.
- RequirementTemplatesPage — save/clone/delete.

### Cross-cutting
- ProfilePage — removed blocking status banners on save and photo upload.
- CalendarSyncPage — rotate now uses single round trip.

## Audited and not changed

These pages have buttons that either don't trigger network calls or rely on inherently-slow operations where a spinner is the right UX, not optimistic state:

- **Document upload, add-version, start application** — need server-generated id/version number; an optimistic placeholder would be misleading.
- **AuthPage signup / login** — kept "Creating account…" / "Signing in…" status messages since password hashing is genuinely slow.
- **PlanningPage, DiscoveryPage, ComparePage assistants** — Gemini / AI calls take seconds; a spinner is correct.
- **RecruiterProgramSettingsPage save** — complex form, alert() confirms what was saved with the new server id.
- **AlertsPage, OfferComparisonPage, CostComparisonPage, ApplicationDetailPage, DashboardPage, RecruiterDashboardPage, RecruiterApplicationDetailsPage** — read-only or pure-navigation pages with no mutation buttons.
- **Filter pills, search inputs, tab switches** — pure client state; already instant.

## Dev-only caveat

React.StrictMode double-mounts effects in development, so every initial-load fetch fires twice in `npm run dev`. This does not happen in production builds and is intentional — it catches double-fetch bugs in effect cleanups. If a fetch *looks* doubled in the Django log during dev, that's StrictMode, not a real perf issue.
