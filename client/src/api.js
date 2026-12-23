const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

export async function get(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, opts);
  if (!res.ok) throw new Error(`API ${path} ${res.status}`);
  return res.json();
}

export async function post(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${path} ${res.status}`);
  return res.json();
}
