import dotenv from "dotenv";
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || "../../.env" });
import http from "node:http";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { WebSocket, WebSocketServer } from "ws";
import { Prisma, PrismaClient } from "@prisma/client";
import { advancePair, applyDelivery, bucketFor, emptyInnings, initialPair, nextDelivery, oversText, predictionPoints, runRate, type Delivery, type InningsState } from "./cricket";
import { makeCommentary, moderateChat } from "./ai";
import { createReplayGate, type LiveEvent } from "./replay";

const prisma: PrismaClient = process.env.LOCAL_DEMO_DB === "1"
  ? new (require(require("node:path").resolve(process.cwd(), "generated/sqlite-client")).PrismaClient)()
  : new PrismaClient();
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) throw new Error("JWT_SECRET must be set to at least 32 characters");
const app = express();
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",") || true }));
app.use(express.json({ limit: "32kb" }));
type AuthUser = { id: string; role: "FAN" | "ADMIN"; name: string; email: string };
type AuthedRequest = Request & { user?: AuthUser };
const sign = (user: AuthUser) => jwt.sign({ sub: user.id, role: user.role, name: user.name, email: user.email }, jwtSecret!, { expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"] });
const authenticate = async (req: AuthedRequest, res: Response, next: NextFunction) => {
  const token = req.header("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, jwtSecret!) as jwt.JwtPayload;
    const user = await prisma.user.findUnique({ where: { id: String(payload.sub) } });
    if (!user) return res.status(401).json({ error: "Invalid session" });
    req.user = { id: user.id, role: user.role, name: user.name, email: user.email };
    next();
  } catch { return res.status(401).json({ error: "Invalid or expired token" }); }
};
const adminOnly = (req: AuthedRequest, res: Response, next: NextFunction) => req.user?.role === "ADMIN" ? next() : res.status(403).json({ error: "Admin role required" });
type Subscriber = (event: LiveEvent) => void;
const hub = new Map<string, Set<Subscriber>>();
let state: InningsState = emptyInnings();
let sequence = 0;
let currentInnings = 1;
let pair = initialPair();
let lastOverStarted = -1;
let simulationTimer: NodeJS.Timeout | undefined;
let simulationRunning = false;
let deliveryQueue: Promise<unknown> = Promise.resolve();

async function seedMatch() {
  await prisma.match.upsert({ where: { id: "demo" }, update: {}, create: { id: "demo", homeTeam: "India", awayTeam: "Australia", battingTeam: "India" } });
  const latest = await prisma.ball.findFirst({ where: { matchId: "demo" }, orderBy: { seq: "desc" } });
  sequence = latest?.seq || 0;
  currentInnings = latest?.innings || 1;
  const balls = await prisma.ball.findMany({ where: { matchId: "demo", innings: currentInnings }, orderBy: { seq: "asc" } });
  state = balls.reduce((acc, b) => applyDelivery(acc, b), emptyInnings());
  pair = balls.reduce((acc, b) => advancePair(acc, b), initialPair());
  lastOverStarted = balls.at(-1)?.over ?? -1;
  if (state.wickets >= 10 || state.legalBalls >= 120) {
    currentInnings++;
    state = emptyInnings();
    pair = initialPair();
    lastOverStarted = -1;
  }
  await prisma.match.update({ where: { id: "demo" }, data: { innings: currentInnings, battingTeam: currentInnings % 2 ? "India" : "Australia" } });
  const pending = await prisma.prediction.findMany({ where: { matchId: "demo", scored: false }, distinct: ["innings", "over"], select: { innings: true, over: true } });
  for (const pick of pending) {
    if (pick.innings < currentInnings || (pick.innings === currentInnings && pick.over < state.over)) {
      await scoreCompletedOver(pick.innings, pick.over);
    }
  }
}
function publish(matchId: string, event: LiveEvent) {
  for (const subscriber of hub.get(matchId) || []) subscriber(event);
}
async function recordDelivery(delivery: Delivery) {
  const stored = await prisma.ball.create({ data: { matchId: "demo", ...delivery } });
  publish("demo", { type: "ball", seq: stored.seq, ball: { seq: stored.seq, innings: stored.innings, over: stored.over, ballInOver: stored.ballInOver, runs: stored.runs, batterRuns: stored.batterRuns, extras: stored.extras, extraType: stored.extraType, wicket: stored.wicket, legal: stored.legal, batter: stored.batter, bowler: stored.bowler } });
  void makeCommentary(delivery).then(text => prisma.commentary.create({ data: { matchId: "demo", ballId: stored.id, text } }).then(() => publish("demo", { type: "commentary", seq: stored.seq, text }))).catch(err => console.error("commentary failed", err));
  state = applyDelivery(state, delivery);
  pair = advancePair(pair, delivery);
  lastOverStarted = delivery.over;
  const inningsEnded = state.wickets >= 10 || state.legalBalls >= 120;
  if (inningsEnded || (delivery.legal && state.ballInOver === 0)) {
    await scoreCompletedOver(delivery.innings, delivery.over).catch(err => console.error("Prediction scoring failed", err));
  }
  if (inningsEnded) {
    await prisma.prediction.updateMany({ where: { matchId: "demo", innings: delivery.innings, over: { gt: delivery.over }, scored: false }, data: { scored: true, points: 0 } }).catch(err => console.error("Prediction void failed", err));
    currentInnings++;
    state = emptyInnings();
    pair = initialPair();
    lastOverStarted = -1;
    await prisma.match.update({ where: { id: "demo" }, data: { innings: currentInnings, battingTeam: currentInnings % 2 ? "India" : "Australia" } }).catch(err => console.error("Innings update failed", err));
  }
  return stored;
}
async function scoreCompletedOver(innings: number, over: number) {
  const balls = await prisma.ball.findMany({ where: { matchId: "demo", innings, over } });
  const actual = bucketFor(balls.reduce((sum, ball) => sum + ball.runs, 0));
  const picks = await prisma.prediction.findMany({ where: { matchId: "demo", innings, over, scored: false } });
  for (const pick of picks) await prisma.prediction.update({ where: { id: pick.id }, data: { scored: true, points: balls.length ? predictionPoints(pick.bucket, actual) : 0 } });
}
async function produceBall() {
  const work = deliveryQueue.then(async () => {
    const delivery = nextDelivery(sequence + 1, state, Math.random, currentInnings, pair);
    const stored = await recordDelivery(delivery);
    sequence = delivery.seq;
    return stored;
  });
  deliveryQueue = work.catch(() => undefined);
  return work;
}
function startSimulator() {
  if (simulationRunning) return;
  simulationRunning = true;
  simulationTimer = setInterval(() => { void produceBall().catch(err => console.error("simulator error", err)); }, 3000);
}
function stopSimulator() { if (simulationTimer) clearInterval(simulationTimer); simulationRunning = false; }

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "krikbuzz-api", database: process.env.LOCAL_DEMO_DB === "1" ? "local-demo" : "postgresql" }));
app.post("/api/auth/signup", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== "string" || name.trim().length < 2 || typeof email !== "string" || typeof password !== "string" || password.length < 8) return res.status(400).json({ error: "Name, valid email, and password of at least 8 characters are required" });
  try {
    const user = await prisma.user.create({ data: { name: name.trim().slice(0, 60), email: email.trim().toLowerCase(), passwordHash: await bcrypt.hash(password, 12) } });
    const publicUser = { id: user.id, name: user.name, email: user.email, role: user.role };
    return res.status(201).json({ token: sign(publicUser), user: publicUser });
  } catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ error: "Email is already registered" }); throw error; }
});
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") return res.status(400).json({ error: "Email and password are required" });
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !await bcrypt.compare(password, user.passwordHash)) return res.status(401).json({ error: "Email or password is incorrect" });
  const publicUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  return res.json({ token: sign(publicUser), user: publicUser });
});
app.get("/api/matches", async (_req, res) => {
  const matches = await prisma.match.findMany({ orderBy: { createdAt: "asc" } });
  return res.json(await Promise.all(matches.map(async match => {
    const latest = await prisma.ball.findFirst({ where: { matchId: match.id }, orderBy: { seq: "desc" } });
    const innings = match.innings;
    const inningsWhere = { matchId: match.id, innings };
    const aggregate = await prisma.ball.aggregate({ where: inningsWhere, _sum: { runs: true } });
    const wickets = await prisma.ball.count({ where: { ...inningsWhere, wicket: true } });
    const legalBalls = await prisma.ball.count({ where: { ...inningsWhere, legal: true } });
    return { ...match, innings, battingTeam: innings % 2 ? "India" : "Australia", score: aggregate._sum.runs || 0, wickets, overs: oversText(legalBalls), runRate: runRate(aggregate._sum.runs || 0, legalBalls), seq: latest?.seq || 0, currentBatter: latest?.innings === innings ? latest.batter : null, currentBowler: latest?.innings === innings ? latest.bowler : null };
  })));
});
app.get("/api/matches/:id/balls", async (req, res) => {
  const matchId = String(req.params.id);
  const since = Number(req.query.since || 0);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: "since must be a non-negative integer" });
  const balls = await prisma.ball.findMany({ where: { matchId, seq: { gt: since } }, orderBy: { seq: "asc" } });
  const commentaries = await prisma.commentary.findMany({ where: { matchId, ballId: { in: balls.map(b => b.id) } } });
  return res.json({ balls, commentary: commentaries.map(c => ({ seq: balls.find(b => b.id === c.ballId)?.seq, text: c.text })) });
});
app.get("/api/matches/:id/leaderboard", async (req, res) => {
  const matchId = String(req.params.id);
  const grouped = await prisma.prediction.groupBy({ by: ["userId"], where: { matchId }, _sum: { points: true }, _count: { id: true }, orderBy: { _sum: { points: "desc" } } });
  const leaderboard = await Promise.all(grouped.map(async row => ({ user: await prisma.user.findUnique({ where: { id: row.userId }, select: { id: true, name: true } }), points: row._sum.points || 0, predictions: row._count.id })));
  return res.json({ leaderboard });
});
app.post("/api/matches/:id/predictions", authenticate, async (req: AuthedRequest, res, next) => {
  const matchId = String(req.params.id);
  const { innings, over, bucket } = req.body || {};
  if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 0 || !["0-5", "6-10", "11+"].includes(bucket)) return res.status(400).json({ error: "innings, over and bucket (0-5, 6-10, 11+) are required" });
  if (matchId !== "demo") return res.status(404).json({ error: "Match not found" });
  const map = { "0-5": "ZERO_FIVE", "6-10": "SIX_TEN", "11+": "ELEVEN_PLUS" } as const;
  const work = deliveryQueue.then(async () => {
    let targetOver = Math.max(state.over, lastOverStarted + 1);
    let targetInnings = currentInnings;
    if (targetOver >= 20) { targetInnings++; targetOver = 0; }
    if (innings !== targetInnings || over !== targetOver) return res.status(409).json({ error: "This over is unavailable. Predict the next open over." });
    const prediction = await prisma.prediction.create({ data: { userId: req.user!.id, matchId, innings, over, bucket: map[bucket as keyof typeof map] } });
    return res.status(201).json(prediction);
  });
  deliveryQueue = work.catch(() => undefined);
  try { await work; }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ error: "You already predicted this over" });
    next(error);
  }
});
const chatTimes = new Map<string, number[]>();
app.get("/api/matches/:id/chat", async (req, res) => {
  const matchId = String(req.params.id);
  const messages = await prisma.chatMessage.findMany({ where: { matchId }, orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { id: true, name: true } } } });
  return res.json({ messages });
});
app.post("/api/matches/:id/chat", authenticate, async (req: AuthedRequest, res) => {
  const matchId = String(req.params.id);
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 500) return res.status(400).json({ error: "Message must be 1 to 500 characters" });
  const now = Date.now(); const key = `${matchId}:${req.user!.id}`; const recent = (chatTimes.get(key) || []).filter(time => now - time < 10_000);
  if (recent.length >= 5) return res.status(429).json({ error: "Chat limit is five messages per 10 seconds" });
  if (!await moderateChat(text)) return res.status(422).json({ error: "Message blocked by chat moderation" });
  recent.push(now); chatTimes.set(key, recent);
  const message = await prisma.chatMessage.create({ data: { matchId, userId: req.user!.id, text }, include: { user: { select: { id: true, name: true } } } });
  publish(matchId, { type: "chat", message });
  return res.status(201).json(message);
});
app.post("/api/matches/:id/ask", async (req, res) => {
  const matchId = String(req.params.id);
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question) return res.status(400).json({ error: "question is required" });
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return res.status(404).json({ error: "Match not found" });
  const balls = await prisma.ball.findMany({ where: { matchId }, orderBy: { seq: "asc" } });
  const currentInningsNumber = match.innings;
  const currentBalls = balls.filter(b => b.innings === currentInningsNumber);
  const total = currentBalls.reduce((sum, b) => sum + b.runs, 0); const wickets = currentBalls.filter(b => b.wicket).length; const legal = currentBalls.filter(b => b.legal).length;
  let answer: string;
  if (/top scorer|most runs|highest scorer/i.test(question)) {
    const scores = new Map<string, number>(); currentBalls.forEach(b => scores.set(b.batter, (scores.get(b.batter) || 0) + b.batterRuns));
    const top = [...scores].sort((a, b) => b[1] - a[1])[0]; answer = top ? `${top[0]} is the top scorer with ${top[1]} runs in the recorded deliveries.` : "I can’t answer that yet; no deliveries have been recorded.";
  } else if (/wicket/i.test(question)) answer = `${wickets} wicket${wickets === 1 ? " has" : "s have"} fallen in the recorded deliveries.`;
  else if (/run rate|scoring rate/i.test(question)) answer = `The current run rate is ${runRate(total, legal).toFixed(2)} runs per over (${total} runs from ${oversText(legal)} overs).`;
  else if (/last over/i.test(question)) {
    const groups = new Map<string, typeof balls>();
    for (const ball of balls) {
      const key = `${ball.innings}:${ball.over}`;
      groups.set(key, [...(groups.get(key) || []), ball]);
    }
    const completed = [...groups.values()].filter(group => group.filter(b => b.legal).length >= 6 ||
      (group[0].innings < currentInnings && group[0].over === Math.max(...balls.filter(b => b.innings === group[0].innings).map(b => b.over))));
    const overBalls = completed.at(-1);
    answer = overBalls ? `${overBalls.reduce((sum, b) => sum + b.runs, 0)} runs were scored in the last completed over (innings ${overBalls[0].innings}, over ${overBalls[0].over + 1}).` : "I can’t answer that yet; no over has been completed.";
  } else answer = "I can only answer questions supported by the match’s recorded score, wickets, batter runs, and overs.";
  return res.json({ answer, groundedIn: { deliveries: balls.length } });
});
app.post("/api/matches/:id/simulate", authenticate, adminOnly, async (req, res) => {
  const count = Number(req.body?.count || 1);
  if (!Number.isInteger(count) || count < 1 || count > 120) return res.status(400).json({ error: "count must be between 1 and 120" });
  const created = []; for (let i = 0; i < count; i++) created.push(await produceBall());
  return res.status(201).json({ created: created.length, fromSeq: created[0].seq, toSeq: created.at(-1)!.seq });
});
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => { console.error(error); return res.status(500).json({ error: "Internal server error" }); });

export function createServer() {
  const server = http.createServer(app); const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "/", "http://localhost");
    if (url.pathname !== "/ws" || !url.searchParams.get("matchId")) { socket.write("HTTP/1.1 404 Not Found\r\n\r\n"); socket.destroy(); return; }
    wss.handleUpgrade(request, socket, head, ws => wss.emit("connection", ws, request));
  });
  wss.on("connection", async (ws, request) => {
    const url = new URL(request.url || "/", "http://localhost"); const matchId = url.searchParams.get("matchId")!; const sinceRaw = Number(url.searchParams.get("since") || 0); const since = Number.isInteger(sinceRaw) && sinceRaw >= 0 ? sinceRaw : 0;
    const subscribers = hub.get(matchId) || new Set<Subscriber>(); hub.set(matchId, subscribers);
    const gate = createReplayGate(since, event => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
    });
    const live: Subscriber = gate.accept;
    subscribers.add(live);
    ws.on("close", () => { subscribers.delete(live); if (!subscribers.size) hub.delete(matchId); });
    try {
      const replay = await prisma.ball.findMany({ where: { matchId, seq: { gt: since } }, orderBy: { seq: "asc" } });
      gate.finish(replay.map(ball => ({ type: "ball", seq: ball.seq, ball })));
    } catch (error) {
      console.error("WebSocket replay failed", error);
      ws.close(1011, "Replay unavailable");
    }
  });
  return { server, wss };
}

async function main() {
  await seedMatch();
  const demoEmail = process.env.DEMO_ADMIN_EMAIL; const demoPassword = process.env.DEMO_ADMIN_PASSWORD;
  if (demoEmail && demoPassword) await prisma.user.upsert({ where: { email: demoEmail.toLowerCase() }, update: {}, create: { email: demoEmail.toLowerCase(), name: "Demo Admin", role: "ADMIN", passwordHash: await bcrypt.hash(demoPassword, 12) } });
  const { server, wss } = createServer(); const port = Number(process.env.PORT || process.env.API_PORT || 4000);
  server.listen(port, () => console.log(`Krikbuzz API listening on ${port}`)); startSimulator();
  const shutdown = () => {
    stopSimulator();
    for (const client of wss.clients) client.close(1001, "Server shutting down");
    server.close(() => { void prisma.$disconnect().finally(() => process.exit(0)); });
  };
  process.on("SIGINT", shutdown); process.on("SIGTERM", shutdown);
}
if (require.main === module) void main().catch(error => { console.error(error); process.exit(1); });
export { app, prisma, recordDelivery, produceBall, stopSimulator, seedMatch };
