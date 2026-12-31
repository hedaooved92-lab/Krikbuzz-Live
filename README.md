# Krikbuzz Live

Krikbuzz Live is a Node.js/Express cricket demo with SQLite storage, JWT authentication, WebSocket ball updates, over predictions, leaderboard, community chat and a database-backed match assistant.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a random secret of at least 32 characters.
3. Set `ADMIN_EMAIL` to the email address that should receive admin access on signup.
4. Install dependencies: `npm ci`.
5. Start: `npm start`.
6. Open `http://localhost:5000`.

The service creates its SQLite tables and the `demo` match automatically. The account matching `ADMIN_EMAIL` receives the admin role when it signs up.

## API
- `GET /api/health`
- `POST /api/auth/signup` — `{ "name": "Fan", "email": "fan@example.com", "password": "at-least-8-chars" }`
- `POST /api/auth/login` — `{ "email": "fan@example.com", "password": "at-least-8-chars" }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=0`
- `POST /api/predictions` (Bearer token) — `{ "innings": 1, "over": 0, "bucket": "0-5" }`; only the next unstarted over is accepted.
- `GET /api/predictions/leaderboard`
- `GET /api/chat` and `POST /api/chat` (Bearer token)
- `POST /api/ask` — database-backed answers about current score, wickets, overs, run rate and latest ball.
- `POST /api/admin/simulate` (admin Bearer token) — generates one ball.
- WebSocket: `ws://localhost:5000/ws?matchId=demo&since=0`

## Demo cricket rules
The continuous demo simulator uses 20-over innings and ends an innings at 10 wickets or 120 legal balls. It advances to the next innings and keeps sequence numbers increasing so WebSocket replay remains ordered. This is a continuous demo feed, not a real scheduled match; innings numbers continue increasing as the feed loops.

## Security and limitations
- Authentication and assistant endpoints have basic in-memory rate limits. These limits reset when the process restarts and are per process.
- Chat moderation is a lightweight phrase/pattern filter, not an AI moderation service.
- The match assistant uses stored match data and fixed answer rules; it is not a generative AI model.
- Configure `CORS_ORIGIN` only when a separate trusted frontend origin is required.
- For production, use persistent storage, backups, centralized rate limiting, stronger moderation, monitoring and an explicit account provisioning process for administrators.

## Tests
Run `npm test`. The smoke test exercises health, frontend delivery, signup/login, validation, chat moderation, assistant, admin simulation, innings transition, scoreboard and WebSocket replay.

## Render
The included `render.yaml` uses a paid web service with a persistent disk mounted at `/var/data`. The persistent disk is required for SQLite data to survive restarts. If deploying on the free instance, data is ephemeral and may be lost when the instance restarts or sleeps. Set `ADMIN_EMAIL` during setup; Render generates `JWT_SECRET`.
