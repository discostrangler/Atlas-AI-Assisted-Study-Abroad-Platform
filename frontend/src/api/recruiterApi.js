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
