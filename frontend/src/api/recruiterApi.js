/**
 * Recruiter domain → Middleware only. All calls hit `/api/recruiter/*`; auth and RBAC are enforced
 * server-side (see `backend/apps/accounts/recruiter_details.py`). UI must not treat the client as a security boundary.
 */
import { fetchForm, fetchJson } from "./httpClient";

export function listRecruiterApplicationDetails() {
  return fetchJson("/api/recruiter/application-details");
}

export function createRecruiterApplicationDetail(formData) {
  return fetchForm("/api/recruiter/application-details", {
    method: "POST",
    body: formData,
  });
}

export function updateRecruiterApplicationDetail(id, payload) {
  return fetchJson(`/api/recruiter/application-details/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateRecruiterApplicationDetailMultipart(id, formData) {
  return fetchForm(`/api/recruiter/application-details/${id}`, {
    method: "PATCH",
    body: formData,
  });
}

export function deleteRecruiterApplicationDetail(id) {
  return fetchJson(`/api/recruiter/application-details/${id}`, {
    method: "DELETE",
  });
}
