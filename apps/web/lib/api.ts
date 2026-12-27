export const API = "";
export function websocketUrl() {
  const configured = process.env.NEXT_PUBLIC_WS_URL;
  const url = new URL(configured || "ws://localhost:4000/ws");
  if (typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(url.hostname) &&
      !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    url.hostname = window.location.hostname;
    if (window.location.protocol === "https:") url.protocol = "wss:";
  }
  return url.toString();
}
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  await initializeSession().catch(() => { throw new Error("Cannot reach the match server. Please try again."); });
  const headers = new Headers(options.headers); headers.set("Content-Type", "application/json");
  const auth = token(); if (auth) headers.set("Authorization", `Bearer ${auth}`);
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { ...options, headers });
  } catch {
    throw new Error("Cannot reach the match server. Check that the API is running and try again.");
  }
  const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`); return data;
}
import { initializeSession, token } from "./session";
export { token } from "./session";
