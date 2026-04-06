const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    credentials: "same-origin",
    ...options,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || data.message || `Request failed ${response.status}`);
  }

  return response.json();
}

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
