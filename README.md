# BeeHex

A Discord-inspired chat application 🐝 — real-time servers, text channels, and direct messages built with a Node.js/Express + Socket.io backend and a React + Vite + Tailwind frontend.

## Preview

| Servers + Channels | Live Chat | Direct Messages |
|---|---|---|
| ![Server list](https://via.placeholder.com/300x200?text=Server+List) | ![Chat area](https://via.placeholder.com/300x200?text=Chat+Area) | ![DM list](https://via.placeholder.com/300x200?text=DM+List) |

> Replace the placeholder images above with real screenshots from `http://localhost:5174` once you've started the dev servers.

## Features

- **Servers** — Create and browse servers (e.g. "The Hive")
- **Text channels** — Multiple channels per server with topics
- **Real-time chat** — Socket.io powered messaging with typing indicators
- **Direct messages** — 1:1 private conversations
- **Online members** — Live presence roster
- **Responsive UI** — Discord-like dark theme with bee-themed accents
- **REST + WebSocket API** — REST for resources, Socket.io for real-time events

## Tech Stack

- **Backend:** Node.js, Express, Socket.io, UUID
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Socket.io client
- **Language:** JavaScript

## Quick Start

### Prerequisites
- Node.js 18+ and npm

### Backend
```bash
cd server
npm install
npm run dev        # http://localhost:4000
```

### Frontend
```bash
cd client
npm install
npm run dev        # http://localhost:5174 (or 5173)
```

Open the frontend URL in your browser. The backend health check is at `http://localhost:4000/api/health`.

### Environment variables
Copy `client/.env.example` to `client/.env` and adjust the URLs if your backend is hosted elsewhere:
- `VITE_API_URL` — base URL for REST fetch calls
- `VITE_SOCKET_URL` — Socket.io server URL
- `VITE_API_TARGET` — Vite dev proxy target (localhost in dev)

## Deployment

### Option 1: Docker (one command)
Run the full stack locally or on any Docker host:

```bash
docker compose up --build
```

- Backend: `http://localhost:4000`
- Frontend: `http://localhost:80`

### Option 2: GitHub Pages (frontend) + hosted backend
GitHub Pages can host the static frontend, but the Express + Socket.io backend needs a separate host (Render, Railway, Fly.io, etc.).

1. Push to `main` — the **CI** workflow (`.github/workflows/ci.yml`) installs deps and builds the client.
2. The **Pages** workflow (`.github/workflows/pages.yml`) builds and deploys `client/dist` to GitHub Pages.
3. Set `VITE_API_TARGET` to your deployed backend URL in the Pages workflow (or via repository secrets) so the frontend calls the right API.

4. Add a repository secret named `BACKEND_URL` pointing to your deployed backend (e.g. `https://beehex-server.onrender.com`). Go to your repo **Settings → Secrets and variables → Actions → New repository secret**.

### Option 3: GitHub Codespaces
Open the repo in [GitHub Codespaces](https://github.com/codespaces) and run:

```bash
docker compose up --build
```

## API Reference

### Servers
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/servers` | List all servers |
| `POST` | `/api/servers` | Create a server (`name`, `description`, `ownerId`) |
| `GET` | `/api/servers/:serverId/channels` | List channels in a server |
| `POST` | `/api/servers/:serverId/channels` | Create a channel (`name`, `type`, `topic`) |

### Channels & Messages
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/channels/:channelId/messages` | Get messages in a channel |

### Direct Messages
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/dms/:userId` | List DMs for a user |
| `POST` | `/api/dms` | Create a DM (`userId`, `otherUserId`) |
| `GET` | `/api/dms/:dmId/messages` | Get messages in a DM |

### Socket.io Events
- `join` — announce a connected user
- `join_channel` / `leave_channel` — join a channel room
- `send_message` — broadcast a channel message (`channelId`, `userId`, `username`, `content`)
- `send_dm` — send a DM (`dmId`, `userId`, `username`, `content`)
- `new_message` — received channel message
- `new_dm_message` — received DM message
- `typing` — typing indicator (`channelId`, `userId`, `username`)
- `users` — online user list

## Project Structure

```
BeeHex/
├── server/                 # Backend (Express + Socket.io)
│   ├── index.js            # API routes + socket handlers
│   ├── package.json
│   ├── Dockerfile
│   └── node_modules/       # (gitignored)
├── client/                 # Frontend (React + Vite + Tailwind)
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── nginx.conf          # production nginx config
│   ├── Dockerfile
│   ├── .env.example
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx
│   │   ├── index.css
│   │   ├── api.js
│   │   ├── context/        # AppContext, SocketContext
│   │   └── components/     # ChatArea, Message, ChannelList, MemberList, DMList, CreateServerModal
│   ├── package.json
│   └── node_modules/       # (gitignored)
├── .github/
│   └── workflows/
│       ├── ci.yml          # build on push/PR
│       └── pages.yml       # deploy frontend to GitHub Pages
├── docker-compose.yml      # one-command full stack
├── .gitignore
├── README.md
└── LICENSE
```

## Screenshots

To add real screenshots:

1. Start both dev servers (`npm run dev` in `server/` and `client/`)
2. Open the frontend URL in your browser
3. Capture the server list, chat area, and DM list views
4. Save them to `client/public/screenshots/` or `/artifacts/`
5. Replace the `via.placeholder.com` URLs in this README with your image paths

## License

MIT
