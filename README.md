# Krikbuzz Live – AI Cricket Match Centre

A full-stack monorepo with a Next.js fan experience and an Express API. The API persists match state in PostgreSQL through Prisma and streams standard JSON WebSocket events at `/ws?matchId=demo&since=0`.

## Requirements

- Node.js 22 or newer
- PostgreSQL 14 or newer (local or managed)
- Optional Gemini API key for model-based commentary and chat moderation

## Local setup

### Local demo without Neon

After installing dependencies and configuring `.env`, run `npm run dev:local`.
This starts the web app and a local SQLite demo API. The page displays a local
demo banner. Accounts, chat and predictions in this mode are stored in
`apps/api/prisma/demo.sqlite` and are separate from Neon. Create a local account
using Join free, even if you already have a Neon account. Stop the running dev
servers before switching modes.

### PostgreSQL setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL` and a `JWT_SECRET` with at least 32 characters. Configure the admin demo credentials before starting the API.
2. Install dependencies: `npm install`
3. Generate Prisma client and apply the checked-in migrations with `npm run db:generate` then `npm run db:migrate`. Both commands load the root `.env` automatically. For Neon, the Prisma command wrapper uses the direct endpoint for migrations when the configured URL uses the pooler.
4. Start API and frontend: `npm run dev`
5. Visit `http://localhost:3000`. The API health check is `http://localhost:4000/api/health`.

The API process creates the `demo` India v Australia match if needed, optionally seeds an admin account from `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD`, and emits one delivery every three seconds. The admin can sign in and manually generate up to 120 extra deliveries per request.

The browser calls the Next.js `/api` route. Next.js forwards these requests to `API_INTERNAL_URL`, or `NEXT_PUBLIC_API_URL` if the internal URL is unset. The default is `http://localhost:4000`. The browser connects to the WebSocket URL separately through `NEXT_PUBLIC_WS_URL`. Restart the web server after changing environment variables.

Dedicated pages are available at `/predictions`, `/leaderboard`, `/chat`, and `/ask`. Login and signup are at `/login` and `/signup`. The `/join-free` route opens signup.

## Tests and load check

- Unit tests: `npm test`
- Production compile: `npm run build`
- 50 WebSocket clients: `node scripts/ws-load-test.mjs` (API must be running)

The 50-client script prints connection and received event counts. The current automated suite covers scoring/over rules, prediction awards, commentary output and moderation fallback. See [TEST_RESULTS.md](./TEST_RESULTS.md) for the checks completed in this workspace and the blocked dependency install.

## Deployment

- **Render API:** use the included `render.yaml` or deploy as a Node web service. Build with `npm ci && npm run db:generate && npm --workspace apps/api run build`, and start with `npm --workspace apps/api run start`. Configure the API environment variables and a managed PostgreSQL `DATABASE_URL`. Apply checked-in migrations with `npm run db:migrate` as a pre-deploy command.
- **Vercel frontend:** import the monorepo, set root directory to `apps/web`, and configure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to the deployed API HTTPS and WSS URLs. Set `WEB_ORIGIN` on the API to the Vercel domain.
- **Neon/Postgres:** use the provider connection string as `DATABASE_URL`; use a direct connection for migrations if the provider supplies a separate pooled URL.

Never commit `.env` or production secrets. See [ARCHITECTURE.md](./ARCHITECTURE.md) for data, API, and AI behavior.
