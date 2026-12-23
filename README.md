# BeeCord

A bee-themed real-time chat application with a React/Vite client and an Express, Socket.IO, and PostgreSQL backend.

## Features

- Email/password registration and login, session logout, and username updates
- PostgreSQL persistence for users, servers, channels, messages, DMs, membership, invites, and bans
- Private server membership, expiring invite links, and role-based permissions
- Owner/admin/moderator roles, member kick/ban, and message deletion
- Authenticated REST and Socket.IO, with identity derived from the server session
- Online presence and typing indicators

## Run locally

Docker Compose is the simplest complete setup. Copy `.env.example` to `.env`, replace both placeholder secrets with long random values, then:

```bash
docker compose up --build
```

The app is served at `http://localhost:80`; PostgreSQL data is kept in the `beecord-postgres` volume. The server applies database migrations on startup.

For manual development, start a PostgreSQL database and set `DATABASE_URL`, `SESSION_SECRET` (at least 32 characters), and `CORS_ORIGINS` before running the server:

```bash
cd server
npm ci
DATABASE_URL=postgres://beecord:password@localhost:5432/beecord \
SESSION_SECRET=use-a-random-secret-at-least-32-characters \
CORS_ORIGINS=http://localhost:5173,http://localhost:5174 \
npm run dev
```

In another terminal:

```bash
cd client
npm ci
npm run dev
```

The health endpoint is `http://localhost:4000/api/health`.

## Configuration and deployment

Backend configuration:

- `DATABASE_URL` or `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, and `PGDATABASE`
- `SESSION_SECRET` — required in production, at least 32 random characters
- `CORS_ORIGINS` — comma-separated exact frontend origins, required in production
- `NODE_ENV=production` — enable secure production cookies; use only behind HTTPS
- `PORT` and `DB_POOL_SIZE` — optional

Client configuration:

- `VITE_API_URL` — backend origin or API base ending in `/api`; defaults to the same-origin `/api` path
- `VITE_SOCKET_URL` — Socket.IO origin; defaults to `VITE_API_URL` without `/api`
- `VITE_API_TARGET` — Vite development proxy target
- `VITE_BASE_PATH` — Vite deployment base (GitHub Pages defaults to `/BeeCord/`; Docker sets `/`)

Production requires HTTPS. Sessions use `HttpOnly`, `Secure`, `SameSite=None` cookies. Browsers may block third-party cookies when the frontend is on GitHub Pages and the API is on an unrelated domain; a custom frontend/API on the same site is recommended. For GitHub Pages, set the `BACKEND_URL` repository secret and configure the backend’s `CORS_ORIGINS` to the Pages site origin.

This implementation does not include email verification or password-reset email delivery. Socket.IO presence and rate limiting use per-process memory and are not shared across replicas; use a shared adapter/store before horizontal scaling. Configure email recovery/verification before opening registration at scale. Use managed PostgreSQL backups and restrict database/network access in production.

## API

All application endpoints except health, `/api/auth/csrf`, registration, and login require an authenticated session. Mutating requests require the session-bound `X-CSRF-Token` returned by `/api/auth/csrf`. The client API helper handles it automatically.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/auth/csrf` | Get a CSRF token |
| `POST` | `/api/auth/register` | Register with `email`, `username`, `password` |
| `POST` | `/api/auth/login` | Sign in with `email`, `password` |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Get the current account |
| `PATCH` | `/api/auth/profile` | Update username |
| `GET` / `POST` | `/api/servers` | List joined servers / create server |
| `GET` / `POST` | `/api/servers/:serverId/channels` | List channels / create channel (moderator+) |
| `GET` | `/api/servers/:serverId/members` | List server members and roles |
| `GET` | `/api/servers/:serverId/bans` | List banned members (moderator+) |
| `POST` | `/api/servers/:serverId/invites` | Create invite (moderator+) |
| `POST` | `/api/invites/:code/join` | Join with invite |
| `PATCH` | `/api/servers/:serverId/members/:userId/role` | Set role (owner/admin) |
| `DELETE` | `/api/servers/:serverId/members/:userId` | Kick member |
| `POST` / `DELETE` | `/api/servers/:serverId/bans/:userId` | Ban / unban member |
| `GET` | `/api/channels/:channelId/messages` | Read latest 100 messages |
| `DELETE` | `/api/channels/:channelId/messages/:messageId` | Delete own message or moderate |
| `GET` / `POST` | `/api/dms` | List DMs / create or retrieve a DM |
| `GET` | `/api/dms/:dmId/messages` | Read DM history |

Socket.IO authenticates with the same session cookie. Events include `join_channel`, `join_dm`, `send_message`, `send_dm`, `typing`, `users`, `new_message`, `new_dm_message`, and `message_deleted`. Client-supplied user IDs and usernames are ignored.

## Tests and CI

Server integration tests use PostgreSQL. Set `TEST_DATABASE_URL` to a dedicated, disposable test database, then run:

```bash
cd server
npm ci
npm test
```

CI provisions PostgreSQL, runs the server integration tests, and builds the client. GitHub Pages deploys the static frontend; the backend must be hosted separately.
