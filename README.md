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
│   └── node_modules/       # (gitignored)
├── client/                 # Frontend (React + Vite + Tailwind)
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx
│   │   ├── index.css
│   │   ├── api.js
│   │   ├── context/        # AppContext, SocketContext
│   │   └── components/     # ChatArea, Message, ChannelList, MemberList, DMList, CreateServerModal
│   ├── package.json
│   └── node_modules/       # (gitignored)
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
