import { fetchJson } from "./httpClient";

export function askDiscoveryAssistant(payload) {
  return fetchJson("/api/discovery/summary", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
