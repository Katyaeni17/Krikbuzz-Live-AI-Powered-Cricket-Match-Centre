"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "../lib/api";
import { saveSession } from "../lib/session";
import { CricketArtwork } from "./CricketArtwork";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (signup && password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await api<{ token: string; user: { role: string; name: string } }>(`/api/auth/${mode}`, {
        method: "POST", body: JSON.stringify({ name, email, password })
      });
      saveSession(result.token, result.user);
      location.href = result.user.role === "ADMIN" ? "/admin" : "/match/demo";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  return <div className="grid-bg px-4 py-8 sm:px-6 md:py-14">
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-panel shadow-2xl lg:grid-cols-[1fr_1.05fr]">
      <section className="flex flex-col justify-center px-6 py-9 sm:px-10 md:py-12">
        <Link href="/" className="mb-8 w-fit text-xs font-semibold text-muted hover:text-pitch">← Back to home</Link>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-pitch">Krikbuzz fan account</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">{signup ? "Join free" : "Welcome back"}</h1>
        <p className="mt-3 text-sm leading-6 text-muted">{signup ? "Create an account to predict overs, chat with fans and follow the live match." : "Log in to return to your predictions and the fan stand."}</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          {signup && <Field label="Full name" value={name} onChange={setName} autoComplete="name" placeholder="Your name" minLength={2} />}
          <Field label="Email address" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" type="email" />
          <div className="relative">
            <Field label="Password" value={password} onChange={setPassword} autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "At least 8 characters" : "Enter your password"} type={visible ? "text" : "password"} minLength={signup ? 8 : undefined} extraPadding />
            <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"} className="absolute right-3 top-9 rounded px-2 py-1 text-xs font-bold text-pitch">{visible ? "Hide" : "Show"}</button>
          </div>
          {signup && <Field label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Repeat your password" type={visible ? "text" : "password"} minLength={8} />}
          {error && <p role="alert" className="rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-pitch px-4 py-3 font-bold text-ink transition hover:brightness-110 disabled:opacity-50">{busy ? "Please wait…" : signup ? "Create free account →" : "Log in →"}</button>
        </form>
        <p className="mt-6 text-sm text-muted">{signup ? "Already have an account?" : "New to Krikbuzz?"}{" "}<Link className="font-bold text-pitch hover:underline" href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Join free"}</Link></p>
      </section>
      <aside className="relative flex min-h-[430px] flex-col justify-end overflow-hidden border-t border-white/10 bg-[#102820] p-6 sm:p-9 lg:min-h-[570px] lg:border-l lg:border-t-0">
        <CricketArtwork />
        <div className="relative z-10">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-pitch">The fan stand</p>
          <h2 className="mt-2 max-w-sm text-3xl font-black tracking-tight">Every ball, together.</h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-white/70">Follow live scores, make over predictions and join the conversation.</p>
          <div className="mt-5 flex flex-wrap gap-2">{["Live scores", "Predictions", "Fan chat"].map(item => <span key={item} className="rounded-full border border-white/15 bg-black/15 px-3 py-1.5 text-xs text-white/80">{item}</span>)}</div>
        </div>
      </aside>
    </div>
  </div>;
}

function Field({ label, value, onChange, placeholder, type = "text", autoComplete, minLength, extraPadding }: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string;
  type?: string; autoComplete: string; minLength?: number; extraPadding?: boolean;
}) {
  return <label className="block">
    <span className="mb-2 block text-sm font-semibold">{label}</span>
    <input required type={type} autoComplete={autoComplete} minLength={minLength} value={value}
      onChange={event => onChange(event.target.value)} placeholder={placeholder}
      className={`w-full rounded-xl border border-white/15 bg-ink px-4 py-3 text-sm outline-none transition placeholder:text-muted/60 focus:border-pitch ${extraPadding ? "pr-16" : ""}`} />
  </label>;
}
