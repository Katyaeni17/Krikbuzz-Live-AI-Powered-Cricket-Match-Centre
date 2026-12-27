# Verification results

## Passed

- `npm test` ran 8 tests across 3 files. Coverage includes scoring, strike rotation, prediction awards, replay buffering and local AI fallbacks.
- `npm run build` compiled the API and generated the Next.js production pages.
- After the final changes, the API TypeScript build and frontend TypeScript check passed again.
- Prisma schema validation and client generation passed. The user reported that the initial Neon migration completed successfully.

## Runtime verification

The local demo API and web server were started successfully. All eight public
pages returned HTTP 200 through the frontend. The Ask button returned a live run
rate in the browser. The 50-client load test passed with all clients receiving
the same deliveries in order.

The execution environment could not reach Neon. The runtime checks above used
the explicit SQLite local demo mode. PostgreSQL end-to-end operation and
account creation in the browser remain unverified in this environment.

```powershell
npm run dev:local
```

In a second terminal in the project directory run

```powershell
node scripts/ws-load-test.mjs
```

The script checks that clients receive the same ordered ball sequences. Full PostgreSQL integration and browser interaction tests remain to be completed against a disposable test database and running app.
