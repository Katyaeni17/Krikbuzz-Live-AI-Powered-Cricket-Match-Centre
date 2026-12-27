"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { predictionTarget, useLiveMatch } from "../lib/useLiveMatch";

type Feature = "predictions" | "leaderboard" | "chat" | "ask";
const titles: Record<Feature, string> = { predictions: "Over predictions", leaderboard: "Fan leaderboard", chat: "Fan chat", ask: "Ask the Match" };
const descriptions: Record<Feature, string> = {
  predictions: "Choose the run total for the next open over. Earn 10 points for an exact bucket and 3 for an adjacent bucket.",
  leaderboard: "See the fans leading the demo match predictions.",
  chat: "Join the live conversation with other fans.",
  ask: "Get answers based on the recorded match statistics."
};
export function FanPage({ feature }: { feature: Feature }) {
  const { signedIn } = useSession();
  const live = useLiveMatch();
  const [input, setInput] = useState("");
  const [result, setResult] = useState("");
  const target = predictionTarget(live.match, live.balls);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    try {
      if (feature === "chat") {
        const message = await api<Parameters<typeof live.addChat>[0]>("/api/matches/demo/chat", { method: "POST", body: JSON.stringify({ text: input }) });
        live.addChat(message); setInput(""); setResult("");
      } else {
        const answer = await api<{ answer: string }>("/api/matches/demo/ask", { method: "POST", body: JSON.stringify({ question: input }) });
        setResult(answer.answer);
      }
    } catch (error) { setResult(error instanceof Error ? error.message : "Request failed."); }
  }
  async function predict(bucket: string) {
    if (!target) return;
    try {
      await api("/api/matches/demo/predictions", { method: "POST", body: JSON.stringify({ ...target, bucket }) });
      setResult(`Saved ${bucket} runs for innings ${target.innings}, over ${target.over + 1}.`);
    } catch (error) { setResult(error instanceof Error ? error.message : "Prediction failed."); }
  }
  return <div className="mx-auto max-w-3xl px-5 py-10">
    <Link href="/match/demo" className="text-sm font-semibold text-pitch">← Match centre</Link>
    <p className="mt-8 text-xs font-bold uppercase tracking-widest text-pitch">India v Australia · Demo</p>
    <h1 className="mt-2 text-4xl font-black">{titles[feature]}</h1>
    <p className="mt-3 leading-6 text-muted">{descriptions[feature]}</p>
    <section className="mt-7 rounded-2xl border border-white/10 bg-panel p-6">
      {live.connectionError && <p role="alert" className="mb-4 text-sm text-amber-300">{live.connectionError}</p>}
      {feature === "predictions" && <>
        <p className="text-sm text-muted">{target ? `Innings ${target.innings} · Over ${target.over + 1}` : "Loading match…"}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">{["0-5","6-10","11+"].map(bucket => <button key={bucket} disabled={!target || !signedIn} onClick={() => predict(bucket)} className="rounded-xl border border-white/15 p-3 font-bold hover:border-pitch disabled:opacity-40">{bucket} runs</button>)}</div>
      </>}
      {feature === "leaderboard" && (live.leaderboard.length ? live.leaderboard.map((row, i) => <div key={row.user?.id || i} className="flex items-center gap-4 border-b border-white/10 py-3"><span className="text-muted">{i + 1}</span><span className="flex-1">{row.user?.name || "Fan"}</span><b className="text-pitch">{row.points} pts</b></div>) : <p className="text-muted">No predictions yet.</p>)}
      {(feature === "chat" || feature === "ask") && <form onSubmit={submit} className="flex gap-2">
        <input required maxLength={500} value={input} onChange={e => setInput(e.target.value)} placeholder={feature === "chat" ? "Message the fan stand" : "Ask about the match"} className="min-w-0 flex-1 rounded-xl border border-white/15 bg-ink px-4 py-3" />
        <button disabled={feature === "chat" && !signedIn} className="rounded-xl bg-pitch px-5 font-bold text-ink disabled:opacity-40">{feature === "chat" ? "Send" : "Ask"}</button>
      </form>}
      {(feature === "chat" || feature === "predictions") && !signedIn && <Link href="/login" className="mt-4 block text-sm text-pitch">Log in to participate →</Link>}
      {result && <p role="status" className="mt-4 rounded-xl bg-white/5 p-3 text-sm">{result}</p>}
      {feature === "chat" && <div className="mt-5 space-y-3">{live.chat.map(message => <div key={message.id} className="rounded-xl bg-white/5 p-3"><b className="text-sm">{message.user.name}</b><p className="mt-1 text-sm text-muted">{message.text}</p></div>)}</div>}
    </section>
  </div>;
}
