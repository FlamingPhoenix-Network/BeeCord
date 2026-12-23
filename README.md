# BeeCord

A bee-themed real-time chat application with a React/Vite client and an Express, Socket.IO, and PostgreSQL backend.

## Features

- Email/password registration and login, session logout, and username updates
- Editable profiles with display names, bios, statuses, image URLs, and community badges
- Discord-style channel categories, permission-controlled text/voice channels, and server member popouts
- Browser-based peer-to-peer voice rooms with microphone controls
- PostgreSQL persistence for users, servers, channels, messages, DMs, membership, invites, and bans
- Private server membership, expiring invite links, and role-based permissions
- Built-in and custom server roles, category/channel permission overrides, member kick/ban, and message deletion
- First-account system administrator bootstrap, global account moderation, and badge management
- Authenticated REST and Socket.IO, with identity derived from the server session
- Online presence and typing indicators

## Run locally

Docker Compose is the simplest complete setup. Copy `.env.example` to `.env`, replace both placeholder secrets with long random values, then:

```bash
docker compose up --build
```

The app is served at `http://localhost:80`; PostgreSQL data is kept in the `beecord-postgres` volume. The server applies database migrations on startup.

The first account on a new database becomes the System Administrator. The profile migration also promotes the earliest existing account once. Create the intended owner account before opening registration publicly; that account can manage users and badges and moderate across servers.

The Docker Nginx frontend serves `500.html` for internal server errors and `down.html` for gateway or service-unavailable errors. Both pages are standalone static files and are included in the client build.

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
- `WEBRTC_ICE_SERVERS` — optional JSON array of WebRTC ICE server objects; defaults to `[]`
- `NODE_ENV=production` — enable secure production cookies; use only behind HTTPS
- `PORT` and `DB_POOL_SIZE` — optional

Client configuration:

- `VITE_API_URL` — backend origin or API base ending in `/api`; defaults to the same-origin `/api` path
- `VITE_SOCKET_URL` — Socket.IO origin; defaults to `VITE_API_URL` without `/api`
- `VITE_API_TARGET` — Vite development proxy target
- `VITE_BASE_PATH` — Vite deployment base (GitHub Pages defaults to `/BeeCord/`; Docker sets `/`)

Production requires HTTPS. Sessions use `HttpOnly`, `Secure`, `SameSite=None` cookies. Browsers may block third-party cookies when the frontend is on GitHub Pages and the API is on an unrelated domain; a custom frontend/API on the same site is recommended. For GitHub Pages, set the `BACKEND_URL` repository secret and configure the backend’s `CORS_ORIGINS` to the Pages site origin.

### Deploy the backend on Render

For a native Node web service, set the root directory to `server`, the build command to `npm ci`, and the start command to `npm start`. Create a Render PostgreSQL database and set these web-service environment variables:

- `DATABASE_URL` — the database's Internal Database URL from Render
- `SESSION_SECRET` — generate a private random value locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"`, then paste its output here. It must be at least 32 characters; do not commit it or put it in client-side variables.
- `CORS_ORIGINS` — the exact frontend origin(s), comma-separated, without paths or trailing slashes. For this repository's GitHub Pages site, use `https://flamingphoenix-network.github.io`.
- `WEBRTC_ICE_SERVERS` — optional JSON ICE server array for voice connectivity; no external ICE service is used by default.
- `NODE_ENV` — `production`

Render provides `PORT` automatically. The server applies its database migrations at startup. If startup still fails, check the Render service logs for missing database settings or migration/connection errors.

Voice rooms use peer-to-peer WebRTC, which can expose participants' network addresses to one another. No external STUN/TURN service is contacted by default; without ICE servers, connections may fail across NATs or restrictive firewalls. Configure `WEBRTC_ICE_SERVERS` with a provider you trust, for example a JSON array of ICE server entries. That configuration is delivered to clients when they join voice, so use credentials intended for client distribution (prefer short-lived TURN credentials). Configuring TURN does not guarantee address privacy because the client does not enforce relay-only mode. Microphone access requires HTTPS or localhost.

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
| `PATCH` | `/api/auth/profile` | Update username, display name, bio, status, and profile image URLs |
| `GET` | `/api/users/:userId/profile` | View a public profile and badges |
| `GET` | `/api/admin/users` | List accounts (system admin) |
| `GET` | `/api/admin/badges` | List awardable badges (system admin) |
| `POST` | `/api/admin/users/:userId/badges` | Award a badge (system admin) |
| `DELETE` | `/api/admin/users/:userId/badges/:badgeKey` | Revoke a badge (system admin) |
| `POST` / `DELETE` | `/api/admin/users/:userId/ban` | Suspend or restore an account (system admin) |
| `GET` / `POST` | `/api/servers` | List joined servers / create server |
| `GET` | `/api/servers/:serverId/channels` | List channels |
| `POST` | `/api/servers/:serverId/channels` | Create a text or voice channel (manage-channels permission) |
| `PATCH` / `DELETE` | `/api/servers/:serverId/channels/:channelId` | Edit or delete a channel (manage-channels permission) |
| `GET` / `POST` | `/api/servers/:serverId/categories` | List or create categories (manage-channels permission to create) |
| `PATCH` / `DELETE` | `/api/servers/:serverId/categories/:categoryId` | Edit or delete a category (manage-channels permission) |
| `GET` | `/api/servers/:serverId/members` | List server members and roles |
| `GET` | `/api/servers/:serverId/roles` | List built-in and custom roles |
| `POST` / `PATCH` / `DELETE` | `/api/servers/:serverId/roles` and `/api/servers/:serverId/roles/:roleId` | Manage custom roles (manage-roles permission) |
| `POST` / `DELETE` | `/api/servers/:serverId/members/:userId/roles/:roleId` | Assign or remove a custom role (manage-roles permission) |
| `GET` / `PUT` | `/api/servers/:serverId/permission-overrides` | Read or configure category/channel overrides (manage-roles permission) |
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

Socket.IO authenticates with the same session cookie. Events include `join_channel`, `leave_channel`, `join_voice`, `leave_voice`, `voice_signal`, `join_dm`, `send_message`, `send_dm`, `typing`, `users`, `new_message`, `new_dm_message`, and `message_deleted`. Client-supplied user IDs and usernames are ignored.

New servers give members channel viewing, messaging, and voice access by default. Channel/category management is limited to moderators and above; custom roles and category/channel overrides can further tailor access.

## Tests and CI

Server integration tests use PostgreSQL. Set `TEST_DATABASE_URL` to a dedicated, disposable test database, then run:

```bash
cd server
npm ci
npm test
```

CI provisions PostgreSQL, runs the server integration tests, and builds the client. GitHub Pages deploys the static frontend; the backend must be hosted separately.
