import { fetchJson } from "./httpClient";

export function getAdminUsers() {
  return fetchJson("/api/admin/users");
}

export function getAdminUser(userId) {
  return fetchJson(`/api/admin/users/${userId}`);
}

export function updateAdminUser(userId, payload) {
  return fetchJson(`/api/admin/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminUser(userId, hard = false) {
  const suffix = hard ? "?hard=1" : "";
  return fetchJson(`/api/admin/users/${userId}${suffix}`, {
    method: "DELETE",
  });
}
