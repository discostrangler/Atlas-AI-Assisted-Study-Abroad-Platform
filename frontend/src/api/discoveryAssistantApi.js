import { fetchJson } from "./httpClient";

export function rankDiscoveryPrograms(payload) {
  return fetchJson("/api/discovery/rank", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getDiscoverySummary(payload) {
  return fetchJson("/api/discovery/summary", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
