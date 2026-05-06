import { fetchJson } from "./httpClient";

export function getPrograms() {
  return fetchJson("/api/programs");
}

export function getProgramDetail(programId) {
  return fetchJson(`/api/programs/${programId}`);
}

export function createProgram(payload) {
  return fetchJson("/api/programs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateProgram(programId, payload) {
  return fetchJson(`/api/programs/${programId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deactivateProgram(programId) {
  return fetchJson(`/api/programs/${programId}`, {
    method: "DELETE",
  });
}

export function deleteProgramHard(programId) {
  return fetchJson(`/api/programs/${programId}?hard=1`, {
    method: "DELETE",
  });
}

export function getApplicationsOverview() {
  return fetchJson("/api/applications/overview");
}

export function addToShortlist(programId) {
  return fetchJson("/api/shortlist", {
    method: "POST",
    body: JSON.stringify({ program_id: programId }),
  });
}

export function removeFromShortlist(programId) {
  return fetchJson(`/api/shortlist/${programId}`, {
    method: "DELETE",
  });
}
