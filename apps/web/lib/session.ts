"use client";
import { useEffect, useState } from "react";

type SessionUser = { name: string; role: string; id?: string; email?: string };
type Mode = "local-demo" | "postgresql";
let mode: Mode = "postgresql";
let ready: Promise<void> | undefined;

export function initializeSession() {
  if (!ready) {
    ready = fetch("/api/health").then(async response => {
      if (!response.ok) throw new Error("Match server unavailable");
      const data = await response.json();
      mode = data.database === "local-demo" ? "local-demo" : "postgresql";
    }).catch(error => { ready = undefined; throw error; });
  }
  return ready;
}
function key(name: string) { return mode === "local-demo" ? `kb-local-${name}` : `kb-${name}`; }
export function token() { return typeof window === "undefined" ? "" : localStorage.getItem(key("token")) || ""; }
export function saveSession(value: string, user: SessionUser) {
  localStorage.setItem(key("token"), value);
  localStorage.setItem(key("user"), JSON.stringify(user));
  window.dispatchEvent(new Event("kb-session-change"));
}
export function clearSession() {
  localStorage.removeItem(key("token")); localStorage.removeItem(key("user"));
  window.dispatchEvent(new Event("kb-session-change"));
}
export function useSession() {
  const [session, setSession] = useState<{ user: SessionUser | null; mode: Mode | null }>({ user: null, mode: null });
  useEffect(() => {
    let active = true;
    const update = () => {
      let user: SessionUser | null = null;
      try { if (token()) user = JSON.parse(localStorage.getItem(key("user")) || "null"); } catch {}
      if (active) setSession({ user, mode });
    };
    void initializeSession().then(update).catch(() => {});
    window.addEventListener("kb-session-change", update);
    return () => { active = false; window.removeEventListener("kb-session-change", update); };
  }, []);
  return { ...session, signedIn: !!session.user };
}
