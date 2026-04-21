/**
 * Resolve numeric tracking `Application.id` for recruiter UI routes.
 * Mock rows may set `backendApplicationId` when aligned with demo DB data.
 *
 * @param {string} [routeParam] — e.g. `app-4821` from `/inbox/:applicationId`
 * @param {number|null|undefined} [backendApplicationId] — optional override from mock row
 * @returns {number|null}
 */
export function resolveBackendApplicationId(routeParam, backendApplicationId) {
  if (backendApplicationId != null && Number.isFinite(Number(backendApplicationId))) {
    return Number(backendApplicationId);
  }
  if (!routeParam) return null;
  const s = String(routeParam);
  const m = s.match(/^app-(\d+)$/i);
  if (m) return parseInt(m[1], 10);
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

/** Map API decision to recruiter inbox-style status for local UI. */
export function decisionToInboxStatus(decision) {
  if (decision === "admit") return "offer";
  if (decision === "waitlist") return "waitlist";
  if (decision === "reject") return "reject";
  return null;
}
