const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const PORT = process.env.PORT || 4000;

// ---------- In-memory data store ----------

const users = new Map(); // socketId -> { id, username, avatar, status }
const servers = new Map(); // id -> server object
const channels = new Map(); // id -> channel object
const serverChannels = new Map(); // serverId -> Set(channelId)
const channelMessages = new Map(); // channelId -> Array<message>
const dms = new Map(); // dmId -> { id, userIds: [a,b], messages: [] }
const userDms = new Map(); // userId -> Set(dmId)

// Seed data
function seed() {
  const demoUser = {
    id: uuidv4(),
    username: "beekeeper",
    avatar: null,
    status: "online",
  };
  users.set("demo", demoUser);

  const hive = {
    id: uuidv4(),
    name: "The Hive",
    description: "BeeHex community headquarters",
    icon: null,
    ownerId: demoUser.id,
    memberIds: [demoUser.id],
    createdAt: Date.now(),
  };
  servers.set(hive.id, hive);

  const general = {
    id: uuidv4(),
    serverId: hive.id,
    name: "general",
    type: "text",
    topic: "Welcome to The Hive!",
    createdAt: Date.now(),
  };
  const announcements = {
    id: uuidv4(),
    serverId: hive.id,
    name: "announcements",
    type: "text",
    topic: "Important announcements",
    createdAt: Date.now(),
  };
  channels.set(general.id, general);
  channels.set(announcements.id, announcements);
  serverChannels.set(hive.id, new Set([general.id, announcements.id]));

  channelMessages.set(general.id, [
    {
      id: uuidv4(),
      channelId: general.id,
      userId: demoUser.id,
      username: demoUser.username,
      content: "Welcome to BeeHex! 🐝 The Hive is now buzzing.",
      createdAt: Date.now() - 10000,
    },
  ]);
  channelMessages.set(announcements.id, [
    {
      id: uuidv4(),
      channelId: announcements.id,
      userId: demoUser.id,
      username: demoUser.username,
      content: "BeeHex is live. Start building your hive.",
      createdAt: Date.now() - 5000,
    },
  ]);
}
seed();

// ---------- REST API ----------

app.get("/api/health", (req, res) => {
  res.json({ ok: true, name: "beehex" });
});

app.get("/api/users", (req, res) => {
  res.json([...users.values()]);
});

app.get("/api/servers", (req, res) => {
  res.json([...servers.values()]);
});

app.get("/api/servers/:serverId/channels", (req, res) => {
  const { serverId } = req.params;
  const channelIds = serverChannels.get(serverId);
  if (!channelIds) return res.status(404).json({ error: "Server not found" });
  const list = [...channelIds].map((id) => channels.get(id)).filter(Boolean);
  res.json(list);
});

app.get("/api/channels/:channelId/messages", (req, res) => {
  const { channelId } = req.params;
  const messages = channelMessages.get(channelId) || [];
  res.json(messages);
});

app.post("/api/servers", (req, res) => {
  const { name, description, ownerId } = req.body;
  if (!name || !ownerId) {
    return res.status(400).json({ error: "name and ownerId required" });
  }
  const server = {
    id: uuidv4(),
    name,
    description: description || "",
    icon: null,
    ownerId,
    memberIds: [ownerId],
    createdAt: Date.now(),
  };
  servers.set(server.id, server);
  serverChannels.set(server.id, new Set());
  res.status(201).json(server);
});

app.post("/api/servers/:serverId/channels", (req, res) => {
  const { serverId } = req.params;
  const { name, type = "text", topic } = req.body;
  const server = servers.get(serverId);
  if (!server) return res.status(404).json({ error: "Server not found" });
  const channel = {
    id: uuidv4(),
    serverId,
    name,
    type,
    topic: topic || "",
    createdAt: Date.now(),
  };
  channels.set(channel.id, channel);
  serverChannels.get(serverId).add(channel.id);
  channelMessages.set(channel.id, []);
  res.status(201).json(channel);
});

app.post("/api/dms", (req, res) => {
  const { userId, otherUserId } = req.body;
  if (!userId || !otherUserId || userId === otherUserId) {
    return res.status(400).json({ error: "invalid users" });
  }
  // find existing DM
  for (const dm of dms.values()) {
    if (
      dm.userIds.includes(userId) &&
      dm.userIds.includes(otherUserId) &&
      dm.userIds.length === 2
    ) {
      return res.json(dm);
    }
  }
  const dmId = uuidv4();
  const dm = { id: dmId, userIds: [userId, otherUserId], messages: [], createdAt: Date.now() };
  dms.set(dmId, dm);
  if (!userDms.has(userId)) userDms.set(userId, new Set());
  if (!userDms.has(otherUserId)) userDms.set(otherUserId, new Set());
  userDms.get(userId).add(dmId);
  userDms.get(otherUserId).add(dmId);
  res.status(201).json(dm);
});

app.get("/api/dms/:userId", (req, res) => {
  const { userId } = req.params;
  const dmIds = userDms.get(userId) || new Set();
  const list = [...dmIds].map((id) => dms.get(id)).filter(Boolean);
  res.json(list);
});

app.get("/api/dms/:dmId/messages", (req, res) => {
  const { dmId } = req.params;
  const dm = dms.get(dmId);
  if (!dm) return res.status(404).json({ error: "DM not found" });
  res.json(dm.messages);
});

// ---------- Socket.io ----------

io.on("connection", (socket) => {
  console.log("user connected:", socket.id);

  socket.on("join", ({ userId, username }) => {
    users.set(socket.id, {
      id: userId || socket.id,
      username: username || `user-${socket.id.slice(0, 5)}`,
      avatar: null,
      status: "online",
    });
    io.emit("users", [...users.values()]);
  });

  socket.on("send_message", ({ channelId, userId, username, content }) => {
    const message = {
      id: uuidv4(),
      channelId,
      userId,
      username,
      content,
      createdAt: Date.now(),
    };
    const msgs = channelMessages.get(channelId) || [];
    msgs.push(message);
    channelMessages.set(channelId, msgs);
    io.to(channelId).emit("new_message", message);
  });

  socket.on("send_dm", ({ dmId, userId, username, content }) => {
    const dm = dms.get(dmId);
    if (!dm) return;
    const message = {
      id: uuidv4(),
      dmId,
      userId,
      username,
      content,
      createdAt: Date.now(),
    };
    dm.messages.push(message);
    io.emit("new_dm_message", { dmId, message });
  });

  socket.on("join_channel", (channelId) => {
    socket.join(channelId);
  });

  socket.on("leave_channel", (channelId) => {
    socket.leave(channelId);
  });

  socket.on("typing", ({ channelId, userId, username }) => {
    socket.to(channelId).emit("typing", { channelId, userId, username });
  });

  socket.on("disconnect", () => {
    users.delete(socket.id);
    io.emit("users", [...users.values()]);
  });
});

server.listen(PORT, () => {
  console.log(`BeeHex server running on http://localhost:${PORT}`);
});
