"use client";
import { useEffect, useState } from "react";
import { api, websocketUrl } from "./api";

export type Ball = { seq: number; innings: number; over: number; ballInOver: number; runs: number; batterRuns: number; extras: number; extraType?: string | null; wicket: boolean; legal: boolean; batter: string; bowler: string };
export type Match = { homeTeam: string; awayTeam: string; battingTeam: string; innings: number; score: number; wickets: number; overs: string; runRate: number; seq: number; currentBatter: string | null; currentBowler: string | null };
type Chat = { id: string; text: string; createdAt: string; user: { name: string } };
type Leader = { user: { id: string; name: string } | null; points: number };

function applyBall(match: Match, ball: Ball): Match {
  if (ball.seq <= match.seq || ball.innings < match.innings) return match;
  const sameInnings = ball.innings === match.innings;
  const score = (sameInnings ? match.score : 0) + ball.runs;
  const wickets = (sameInnings ? match.wickets : 0) + Number(ball.wicket);
  const parts = match.overs.split(".").map(Number);
  const legal = (sameInnings ? parts[0] * 6 + parts[1] : 0) + Number(ball.legal);
  if (wickets >= 10 || legal >= 120) {
    const innings = ball.innings + 1;
    return { ...match, seq: ball.seq, innings, battingTeam: innings % 2 ? match.homeTeam : match.awayTeam, score: 0, wickets: 0, overs: "0.0", runRate: 0, currentBatter: null, currentBowler: null };
  }
  return { ...match, seq: ball.seq, innings: ball.innings, battingTeam: ball.innings % 2 ? match.homeTeam : match.awayTeam, score, wickets, overs: `${Math.floor(legal / 6)}.${legal % 6}`, runRate: legal ? Number((score * 6 / legal).toFixed(2)) : 0, currentBatter: ball.batter, currentBowler: ball.bowler };
}

export function useLiveMatch() {
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [commentary, setCommentary] = useState<Record<number, string>>({});
  const [chat, setChat] = useState<Chat[]>([]);
  const [leaderboard, setLeaderboard] = useState<Leader[]>([]);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let cursor = 0;
    const refreshLeaderboard = () => api<{ leaderboard: Leader[] }>("/api/matches/demo/leaderboard")
      .then(data => { if (!stopped) setLeaderboard(data.leaderboard.slice(0, 5)); }).catch(() => {});
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(`${websocketUrl()}?matchId=demo&since=${cursor}`);
      socket.onopen = () => { setConnected(true); setConnectionError(""); };
      socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.type === "ball" && message.seq > cursor) {
          cursor = message.seq;
          const ball: Ball = message.ball;
          setBalls(old => [ball, ...old.filter(b => b.seq !== ball.seq)].sort((a,b) => b.seq-a.seq).slice(0,18));
          setMatch(old => old ? applyBall(old, ball) : old);
        } else if (message.type === "commentary") {
          setCommentary(old => ({ ...old, [message.seq]: message.text }));
        } else if (message.type === "chat") {
          setChat(old => [message.message, ...old.filter(m => m.id !== message.message.id)].slice(0,50));
        }
      };
      socket.onclose = () => { setConnected(false); if (!stopped) retry = setTimeout(connect, 1500); };
    };
    const initialize = async () => {
      try {
        const matches = await api<(Match & { id: string })[]>("/api/matches");
        const current = matches.find(m => m.id === "demo");
        if (!current) throw new Error("Demo match is unavailable.");
        if (stopped) return;
        cursor = current.seq;
        setMatch(current);
        setConnectionError("");
        connect();
        void api<{ balls: Ball[]; commentary: { seq: number; text: string }[] }>(`/api/matches/demo/balls?since=${Math.max(0, cursor-18)}`)
          .then(data => {
            if (stopped) return;
            setBalls(old => [...new Map([...data.balls, ...old].map(b => [b.seq,b])).values()].sort((a,b) => b.seq-a.seq).slice(0,18));
            setCommentary(old => ({ ...Object.fromEntries(data.commentary.map(c => [c.seq,c.text])), ...old }));
          }).catch(() => {});
        void api<{ messages: Chat[] }>("/api/matches/demo/chat").then(data => {
          if (!stopped) setChat(old => [...new Map([...old,...data.messages].map(m => [m.id,m])).values()].slice(0,50));
        }).catch(() => {});
        void refreshLeaderboard();
      } catch (error) {
        if (!stopped) {
          setConnectionError(error instanceof Error ? error.message : "Unable to load match.");
          retry = setTimeout(initialize, 3000);
        }
      }
    };
    void initialize();
    const poll = setInterval(refreshLeaderboard, 10000);
    return () => { stopped = true; clearTimeout(retry); clearInterval(poll); socket?.close(); };
  }, []);
  function addChat(message: Chat) { setChat(old => [message, ...old.filter(m => m.id !== message.id)].slice(0,50)); }
  return { match, balls, commentary, chat, leaderboard, connected, connectionError, addChat };
}

export function predictionTarget(match: Match | null, balls: Ball[]) {
  if (!match) return null;
  const current = balls.find(b => b.innings === match.innings);
  const over = Math.max(Number(match.overs.split(".")[0]), current ? current.over + 1 : 0);
  return over >= 20 ? { innings: match.innings + 1, over: 0 } : { innings: match.innings, over };
}
