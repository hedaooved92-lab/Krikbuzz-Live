# Krikbuzz Live

Krikbuzz Live is a Node.js/Express cricket live-score backend with SQLite storage, JWT authentication, WebSocket ball updates, predictions, leaderboard, chat, and a score Q&A endpoint.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a long, random value.
3. Install dependencies: `npm ci`
4. Start: `npm start`
5. Set `ADMIN_EMAIL` to the email address that should receive admin access on signup.
6. Health check: `http://localhost:5000/api/health`
7. Open `http://localhost:5000` for the responsive web interface.

The service creates its SQLite tables and the `demo` match automatically. The email matching `ADMIN_EMAIL` receives the admin role when that account signs up; other accounts are fans.

## API
- `GET /api/health`
- `POST /api/auth/signup` — `{ "name": "Fan", "email": "fan@example.com", "password": "at-least-8-chars" }`
- `POST /api/auth/login` — `{ "email": "fan@example.com", "password": "at-least-8-chars" }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=0`
- `POST /api/predictions` (Bearer token) — `{ "innings": 1, "over": 0, "bucket": "0-5" }`
- `GET /api/predictions/leaderboard`
- `GET /api/chat` (Bearer token)
- `POST /api/chat` (Bearer token) — `{ "text": "Good match!" }`
- `POST /api/ask` — `{ "question": "What is the current score?" }`
- `POST /api/admin/simulate` (admin Bearer token) — generates one ball
- WebSocket: `ws://localhost:5000/ws?matchId=demo&since=0`

## Deployment (Render)
The included `render.yaml` configures a Node web service and a persistent disk mounted at `/var/data`. Deploy the repository using Render Blueprint. Render generates `JWT_SECRET` automatically. During Blueprint setup, provide `ADMIN_EMAIL`; SQLite is stored at `/var/data/krikbuzz.db`. The persistent disk requires a paid Render service plan.

## Important implementation notes
- The live simulator generates a demo ball every three seconds.
- Chat moderation currently uses a small keyword list; it is **not** an AI moderation model.
- `/api/ask` currently uses database-backed rules; it is **not** a generative AI model.
- The simulator is a continuous demo feed and does not yet implement complete real-match innings/over termination rules.
- A responsive browser interface is served from the same Node service at `/`.
- For production, review rate limiting, moderation, logging, authentication, and database backup policies before exposing the service publicly.
