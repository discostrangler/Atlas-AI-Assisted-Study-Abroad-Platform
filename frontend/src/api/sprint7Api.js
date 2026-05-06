/**
 * Sprint 7 API surface: alerts, offers, cost comparison, missing-doc checklist,
 * calendar feed, and admin requirement templates. All routes share the same
 * fetchJson helper so the friendly Gemini-busy detail surfacing covered by tests
 * works here too.
 */
import { fetchJson } from "./httpClient";

// Alerts dashboard --------------------------------------------------
export function getStudentAlerts() {
  return fetchJson("/api/student/alerts");
}

// Multi-offer comparison --------------------------------------------
export function getStudentOffers() {
  return fetchJson("/api/student/offers");
}

// Cost comparison ---------------------------------------------------
export function getCostComparison() {
  return fetchJson("/api/student/cost-comparison");
}

// Missing-doc checklist (per application) ---------------------------
export function getMissingDocuments(applicationId) {
  return fetchJson(`/api/applications/${applicationId}/missing-documents`);
}

// Calendar feed -----------------------------------------------------
export function getCalendarFeedUrl() {
  return fetchJson("/api/calendar/feed-url");
}

export function rotateCalendarFeed() {
  return fetchJson("/api/calendar/feed-rotate", { method: "POST" });
}

// Requirement templates --------------------------------------------
export function listRequirementTemplates() {
  return fetchJson("/api/admin/templates");
}

export function getRequirementTemplate(templateId) {
  return fetchJson(`/api/admin/templates/${templateId}`);
}

export function createRequirementTemplate(payload) {
  return fetchJson("/api/admin/templates", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateRequirementTemplate(templateId, payload) {
  return fetchJson(`/api/admin/templates/${templateId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteRequirementTemplate(templateId) {
  return fetchJson(`/api/admin/templates/${templateId}`, { method: "DELETE" });
}

export function cloneRequirementTemplate(templateId, payload = {}) {
  return fetchJson(`/api/admin/templates/${templateId}/clone`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function applyTemplateToListing(listingId, templateId) {
  return fetchJson(`/api/recruiter/listings/${listingId}/apply-template`, {
    method: "POST",
    body: JSON.stringify({ template_id: templateId }),
  });
}
