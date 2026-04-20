import { fetchJson } from "./httpClient";

export function askCompareAssistant(payload) {
  return fetchJson("/api/compare/assistant", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
