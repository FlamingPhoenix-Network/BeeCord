const configuredApiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const API_BASE = configuredApiUrl.endsWith("/api")
  ? configuredApiUrl
  : `${configuredApiUrl}/api`;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request(path, options = {}) {
  const normalizedPath = `/${path.replace(/^\/+/, "").replace(/^api(?:\/|$)/, "")}`;
  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    credentials: "include",
    ...options,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    throw new ApiError(data?.error || `Request failed (${response.status})`, response.status);
  }
  return data;
}

export function get(path, options = {}) {
  return request(path, options);
}

async function mutate(method, path, body) {
  const { csrfToken } = await get("/auth/csrf");
  return request(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function post(path, body) {
  return mutate("POST", path, body);
}

export function patch(path, body) {
  return mutate("PATCH", path, body);
}

export function put(path, body) {
  return mutate("PUT", path, body);
}

export function del(path) {
  return mutate("DELETE", path);
}
