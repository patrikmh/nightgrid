let csrf = document.cookie.split("; ").find((row) => row.startsWith("ng_csrf="))?.split("=")[1] ?? "";

async function refreshCsrf() {
  csrf = document.cookie.split("; ").find((row) => row.startsWith("ng_csrf="))?.split("=")[1] ?? "";
}

export async function authStatus(): Promise<{ source: string; paired: boolean; configured: boolean }> {
  const res = await fetch("/api/auth/status", { credentials: "same-origin" });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ source: string; paired: boolean; configured: boolean }>;
}

export async function ensureSession() {
  await refreshCsrf();
  if (csrf.length === 64) return;
  const status = await authStatus();
  if (status.source !== "sim") return;
  await fetch("/api/session", { method: "POST", credentials: "same-origin" });
  await refreshCsrf();
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  await ensureSession();
  const send = async () => {
    await refreshCsrf();
    const headers = new Headers(init.headers);
    if (init.body) headers.set("content-type", "application/json");
    if (csrf) headers.set("x-csrf-token", csrf);
    return fetch(path, { ...init, headers, credentials: "same-origin" });
  };
  let res = await send();
  if (res.status === 401 || res.status === 403) {
    const detail = await res.clone().text();
    if (res.status === 401 || detail.includes("csrf")) {
      csrf = "";
      const status = await authStatus();
      if (status.source === "sim") await fetch("/api/session", { method: "POST", credentials: "same-origin" });
      res = await send();
    }
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}

export function requestId() {
  return crypto.randomUUID();
}
