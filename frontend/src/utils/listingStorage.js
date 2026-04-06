/**
 * Persist recruiter listing drafts locally until a backend API exists.
 * Key: atlas-recruiter-listings-v1
 */

const STORAGE_KEY = "atlas-recruiter-listings-v1";

/** @returns {{ id: string, form: object, createdAt: number, updatedAt: number }[]} */
export function loadAllSavedListings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** @param {string} id */
export function loadSavedListingById(id) {
  return loadAllSavedListings().find((r) => r.id === id) || null;
}

/**
 * @param {{ id: string, form: object, createdAt?: number }} record
 */
export function upsertSavedListing(record) {
  const all = loadAllSavedListings();
  const idx = all.findIndex((r) => r.id === record.id);
  const now = Date.now();
  const next = {
    id: record.id,
    form: record.form,
    createdAt: record.createdAt ?? (idx >= 0 ? all[idx].createdAt : now),
    updatedAt: now,
  };
  if (idx >= 0) all[idx] = next;
  else all.push(next);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  return next;
}

/** @param {string} id */
export function deleteSavedListing(id) {
  const all = loadAllSavedListings().filter((r) => r.id !== id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

/**
 * Build a table row for My listings from saved form + id.
 * @param {object} form
 * @param {string} id
 */
export function savedFormToTableRow(form, id) {
  const visRaw = (form.visibilityLabel || "").toLowerCase();
  const visibility = visRaw.includes("invite") ? "invite_only" : "public";
  const status = form.listingStatus || "draft";
  const dl = (form.deadlinesText || "").split("\n").map((l) => l.trim()).find(Boolean);
  return {
    id,
    programName: form.programTitle?.trim() || "Untitled program",
    degree: form.degreeLevel?.trim() || "—",
    intakeTerm: form.entryTerm?.trim() || "—",
    visibility,
    status,
    applicationsCount: 0,
    nextDeadlineLabel: dl ? (dl.length > 40 ? `${dl.slice(0, 37)}…` : dl) : "—",
    daysUntilDeadline: null,
    _savedLocally: true,
  };
}
