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

export function createStudentOnboarding(payload) {
  return fetchJson("/api/onboarding/student", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createRecruiterOnboarding(payload) {
  return fetchJson("/api/onboarding/recruiter", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createAdminOnboarding(payload) {
  return fetchJson("/api/onboarding/admin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function login(payload) {
  return fetchJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function logout() {
  return fetchJson("/api/auth/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function getCurrentProfile() {
  return fetchJson("/api/auth/me");
}

export function updateProfile(userId, payload) {
  return fetchJson(`/api/profiles/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function uploadProfilePhoto(userId, file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/profiles/${userId}/photo`, {
    method: "POST",
    body: formData,
    credentials: "same-origin",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || data.message || `Request failed ${response.status}`);
  }

  return response.json();
}
