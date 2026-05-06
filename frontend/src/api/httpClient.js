/**
 * API boundary: all HTTP calls to the backend (middleware) go through here.
 * UI code should import domain modules (profileApi, recruiterApi), not fetch() URLs directly.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const SESSION_TOKEN_KEY = "atlas_session_token";

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function setSessionToken(token) {
  if (token) localStorage.setItem(SESSION_TOKEN_KEY, token);
}

export function clearSessionToken() {
  localStorage.removeItem(SESSION_TOKEN_KEY);
}

function authHeader() {
  const token = localStorage.getItem(SESSION_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * JSON request/response helper. Auth/session is enforced server-side; this only forwards cookies.
 */
export async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
      ...(options.headers || {}),
    },
    credentials: "include",
    ...options,
  });

  
  if (!response.ok) {
  const data = await response.json().catch(() => ({}));
  const detail = Array.isArray(data.detail)
    ? data.detail.map(e => e.msg).join(", ")
    : data.detail || data.message || `Request failed ${response.status}`;
  throw new Error(detail);
}

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export async function fetchForm(path, options) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      ...authHeader(),
      ...((options && options.headers) || {}),
    },
    credentials: "include",
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || `Request failed ${response.status}`);
  }
  return data;
}
