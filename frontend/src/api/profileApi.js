import { fetchForm, fetchJson } from "./httpClient";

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
  return fetchForm(`/api/profiles/${userId}/photo`, {
    method: "POST",
    body: formData,
  });
}
