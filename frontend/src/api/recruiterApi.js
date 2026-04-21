/**
 * Recruiter supplemental postings (application details) → `/api/recruiter/postings`.
 * Auth and RBAC are enforced server-side (`backend/apps/accounts/recruiter_details.py`).
 */
import { fetchForm, fetchJson } from "./httpClient";

export function listRecruiterApplicationDetails() {
  return fetchJson("/api/recruiter/postings");
}

export function createRecruiterApplicationDetail(formData) {
  return fetchForm("/api/recruiter/postings", {
    method: "POST",
    body: formData,
  });
}

export function updateRecruiterApplicationDetail(id, payload) {
  return fetchJson(`/api/recruiter/postings/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateRecruiterApplicationDetailMultipart(id, formData) {
  return fetchForm(`/api/recruiter/postings/${id}`, {
    method: "PATCH",
    body: formData,
  });
}

export function deleteRecruiterApplicationDetail(id) {
  return fetchJson(`/api/recruiter/postings/${id}`, {
    method: "DELETE",
  });
}

/** Server-side fetch of a public program page (bypasses CORS); returns `{ text, source_url, fetched_title }`. */
export function fetchRecruiterImportUrl(url) {
  return fetchJson("/api/recruiter/import-url", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

/**
 * Set final admit / waitlist / reject on a student application (PATCH).
 * @param {number} appId — tracking `Application.id` (integer).
 * @param {"admit"|"waitlist"|"reject"} decision
 */
export function patchRecruiterApplicationDecision(appId, decision) {
  return fetchJson(`/api/recruiter/applications/${appId}/decision`, {
    method: "PATCH",
    body: JSON.stringify({ decision }),
  });
}

/**
 * List applications for programs owned by the authenticated recruiter.
 * Admins see all. Returns `{ applications: InboxApplication[] }` aligned with
 * the UI shape documented in `recruiterInboxUi.js`.
 */
export function listRecruiterApplications() {
  return fetchJson("/api/recruiter/applications");
}

/** Single aggregated payload for the recruiter home page (stats, tasks, activity, deadlines, notifications). */
export function fetchRecruiterDashboardSummary() {
  return fetchJson("/api/recruiter/dashboard/summary");
}

/**
 * Fetch a single recruiter-visible application detail.
 * @param {number} appId — tracking `Application.id`.
 */
export function fetchRecruiterApplicationDetail(appId) {
  return fetchJson(`/api/recruiter/applications/${appId}`);
}

/**
 * Patch recruiter-visible fields on an application.
 * Supported keys: `status`, `reviewer_user_id`, `reviewer_email`, `internal_notes`.
 * @param {number} appId
 * @param {{ status?: string, reviewer_user_id?: number | null, reviewer_email?: string, internal_notes?: string }} patch
 */
export function patchRecruiterApplication(appId, patch) {
  return fetchJson(`/api/recruiter/applications/${appId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/**
 * Fetch rubric rows for an application (all reviewers combined).
 * @param {number} appId
 */
export function fetchApplicationRubric(appId) {
  return fetchJson(`/api/recruiter/applications/${appId}/rubric`);
}

/**
 * Replace the current reviewer's rubric rows.
 * @param {number} appId
 * @param {{ key: string, label?: string, weight_pct: number, score: number | null }[]} rows
 */
export function putApplicationRubric(appId, rows) {
  return fetchJson(`/api/recruiter/applications/${appId}/rubric`, {
    method: "PUT",
    body: JSON.stringify({ rows }),
  });
}

// ─── Recruiter Settings (branding, notifications, team, API keys) ───────────

export function getRecruiterBranding() {
  return fetchJson("/api/recruiter/settings/branding");
}

export function patchRecruiterBranding(patch) {
  return fetchJson("/api/recruiter/settings/branding", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function getRecruiterNotifications() {
  return fetchJson("/api/recruiter/settings/notifications");
}

export function patchRecruiterNotifications(patch) {
  return fetchJson("/api/recruiter/settings/notifications", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function listRecruiterTeam() {
  return fetchJson("/api/recruiter/settings/team");
}

export function createRecruiterTeamInvite({ email, full_name, role }) {
  return fetchJson("/api/recruiter/settings/team", {
    method: "POST",
    body: JSON.stringify({ email, full_name, role }),
  });
}

export function patchRecruiterTeamInvite(inviteId, patch) {
  return fetchJson(`/api/recruiter/settings/team/${inviteId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteRecruiterTeamInvite(inviteId) {
  return fetchJson(`/api/recruiter/settings/team/${inviteId}`, { method: "DELETE" });
}

export function listRecruiterApiKeys() {
  return fetchJson("/api/recruiter/settings/api-keys");
}

/** Rotate: revokes existing active keys and returns the new plaintext token ONCE. */
export function rotateRecruiterApiKey(label = "") {
  return fetchJson("/api/recruiter/settings/api-keys", {
    method: "POST",
    body: JSON.stringify({ label }),
  });
}

export function revokeRecruiterApiKey(keyId) {
  return fetchJson(`/api/recruiter/settings/api-keys/${keyId}`, { method: "DELETE" });
}
