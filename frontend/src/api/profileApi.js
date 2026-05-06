import { clearSessionToken, fetchForm, fetchJson, setSessionToken } from "./httpClient";

async function postWithSession(path, payload) {
  const data = await fetchJson(path, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (data && data.session_token) setSessionToken(data.session_token);
  return data;
}

export function createStudentOnboarding(payload) {
  return postWithSession("/api/onboarding/student", payload);
}

export function createRecruiterOnboarding(payload) {
  return postWithSession("/api/onboarding/recruiter", payload);
}

export function createAdminOnboarding(payload) {
  return postWithSession("/api/onboarding/admin", payload);
}

export function login(payload) {
  return postWithSession("/api/auth/login", payload);
}

export async function logout() {
  try {
    return await fetchJson("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
  } finally {
    clearSessionToken();
  }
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
