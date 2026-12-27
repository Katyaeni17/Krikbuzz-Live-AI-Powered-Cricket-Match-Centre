# Architecture and operating notes

## Services

- `apps/web`: Next.js App Router UI, Tailwind styling, browser fetch and native WebSocket client.
- `apps/api`: Express REST API, native `ws` upgrade endpoint, Prisma persistence, simulator and AI adapter.
- PostgreSQL is the durable source of truth for users, match deliveries, chat, predictions and commentary.

The match centre fetches the current persisted snapshot and subscribes to `/ws?matchId=demo&since=<snapshot sequence>`. The WebSocket server subscribes before querying replay. Events that arrive during replay are buffered and sent afterward. Ball sequences already replayed are skipped. Each delivery has a unique `(matchId, seq)` constraint. The broadcast follows successful persistence.

The simulator advances the sequence and score state in one API process. For a single Render instance this keeps one continuous simulator. If horizontally scaling API instances, move simulation ownership to a dedicated worker or distributed lease and use a durable event transport (for example PostgreSQL NOTIFY or Redis Streams) before running multiple API replicas.

## Cricket calculations

`Ball.runs` is team runs, including extras. `batterRuns` excludes extras. Wides and no-balls have `legal=false`, so they add runs without incrementing the legal-ball count. Overs use cricket notation (`whole overs`.`remaining legal balls`). Run rate is total runs divided by legal balls and multiplied by six. The simulator rotates strike, changes bowlers by over and starts a new innings after ten wickets or 120 legal balls. The demo continues with alternating innings indefinitely.

## Authentication and roles

Signup always creates a `FAN`; the server never accepts a client-supplied role. Passwords use bcrypt with 12 rounds. JWTs carry a subject and role claim; protected routes resolve the user from the database. Simulation requires an authenticated `ADMIN`. Seed admin credentials are read only from environment variables when the API starts.

## API contract

All paths are prefixed by `/api` except WebSocket. JSON errors use `{ "error": "message" }`.

| Method and path | Body / response |
| --- | --- |
| `GET /api/health` | `{ ok, service }` |
| `POST /api/auth/signup` | body `{ name, email, password }`; `201 { token, user }` |
| `POST /api/auth/login` | body `{ email, password }`; `{ token, user }` |
| `GET /api/matches` | array of match records with score, wickets, overs, runRate and seq |
| `GET /api/matches/:id/balls?since=N` | `{ balls, commentary }`, ascending sequence after N |
| `GET /api/matches/:id/leaderboard` | `{ leaderboard: [{ user, points, predictions }] }` |
| `POST /api/matches/:id/predictions` | bearer token; `{ innings, over, bucket: "0-5" | "6-10" | "11+" }` |
| `POST /api/matches/:id/chat` | bearer token; `{ text }`; returns saved message with public user name |
| `POST /api/matches/:id/ask` | `{ question }`; `{ answer, groundedIn: { deliveries } }` |
| `POST /api/matches/:id/simulate` | admin bearer token; optional `{ count }`, default 1, max 120 |

WebSocket accepts `ball` objects with an increasing integer `seq`, and asynchronous `commentary` and `chat` events. New clients replay all persisted balls after the requested cursor in order.

Predictions use a unique user/match/innings/over constraint. The next open over is selected on the server. Submissions and deliveries are serialized in the simulator process. Completed overs are scored immediately. An exact bucket earns 10, an adjacent bucket earns 3, otherwise 0. Predictions for an over that never starts receive zero points when the innings ends. Leaderboard points remain persisted.

Chat is authenticated and limited to five accepted messages per user per 10 seconds per API process. Gemini moderation is used when `GEMINI_API_KEY` is configured; a deterministic abuse filter is used if the key is absent or the provider is temporarily unavailable. For multiple API replicas, move rate limits to a shared store.

## AI use and grounding

Delivery commentary generation is fire-and-forget after the ball is stored and broadcast. The prompt receives only that delivery. When Gemini is unavailable, a deterministic one-line delivery renderer is used. Ask the Match answers supported statistical questions from persisted delivery rows, and refuses unsupported questions; it does not ask a model to invent scores. No API key is sent to the browser.

## Database models

- `User`: unique email, bcrypt hash and `FAN`/`ADMIN` role.
- `Match`: durable match identity and team metadata.
- `Ball`: unique sequence per match, score details, legal-ball metadata and player labels.
- `Prediction`: unique user/match/innings/over pick and scored points.
- `ChatMessage`: user-authored match chat with timestamps.
- `Commentary`: one generated line per ball.

Foreign keys cascade on parent deletion. Indexes support match ball replay, over prediction settlement and chronological chat/commentary reads.

## Verification status

Unit tests cover scoring, strike rotation, prediction bucket awards, replay buffering, commentary and moderation fallback. A 50-client WebSocket load script is provided at `scripts/ws-load-test.mjs`. Full API and PostgreSQL integration tests still require a disposable database.
