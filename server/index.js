const crypto = require("node:crypto");
const express = require("express");
const http = require("node:http");
const cors = require("cors");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { Server } = require("socket.io");
const { pool, migrate } = require("./db");

const isProduction = process.env.NODE_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;
if (isProduction && (!sessionSecret || sessionSecret.length < 32)) {
  throw new Error("SESSION_SECRET must contain at least 32 characters in production");
}
if (isProduction && !process.env.CORS_ORIGINS) {
  throw new Error("CORS_ORIGINS must be configured in production");
}

const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173,http://localhost:5174,http://localhost:4173,http://localhost")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
if (isProduction) app.set("trust proxy", 1);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed"));
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token"],
}));
app.use(express.json({ limit: "20kb" }));

const sessionMiddleware = session({
  name: "beecord.sid",
  store: new PgSession({
    pool,
    tableName: "user_sessions",
    createTableIfMissing: true,
  }),
  secret: sessionSecret || "development-only-session-secret-change-me",
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  },
});
app.use(sessionMiddleware);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST"],
  },
});
io.engine.use(sessionMiddleware);

const onlineSockets = new Map();
const messageTimes = new Map();
const typingTimes = new Map();
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.display_name || user.username,
    aboutMe: user.about_me || "",
    avatarUrl: user.avatar_url || "",
    bannerUrl: user.banner_url || "",
    customStatus: user.custom_status || "",
    systemRole: user.system_role || "user",
    badges: user.badges || [],
    createdAt: user.created_at,
  };
}

function publicProfile(user) {
  const { email: _email, ...profile } = publicUser(user);
  return profile;
}

const publicUserQuery = `
  SELECT u.id, u.email, u.username, u.display_name, u.about_me, u.avatar_url,
         u.banner_url, u.custom_status, u.system_role, u.created_at,
         COALESCE((
           SELECT json_agg(json_build_object(
             'key', b.key, 'name', b.name, 'description', b.description
           ) ORDER BY b.name)
           FROM user_badges ub JOIN badges b ON b.key = ub.badge_key
           WHERE ub.user_id = u.id
         ), '[]'::json) AS badges,
         EXISTS (
           SELECT 1 FROM system_user_bans sb WHERE sb.user_id = u.id
         ) AS is_banned
  FROM users u
`;

async function findUserById(userId) {
  const result = await pool.query(`${publicUserQuery} WHERE u.id = $1`, [userId]);
  return result.rows[0] || null;
}

function validText(value, maxLength) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

function optionalHttpsUrl(value, label) {
  if (typeof value !== "string" || value.length > 2048) {
    throw httpError(400, `${label} must be a valid HTTPS URL`);
  }
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Invalid URL");
    }
    return url.toString();
  } catch {
    throw httpError(400, `${label} must be a valid HTTPS URL`);
  }
}

function createCsrfToken() {
  return crypto.randomBytes(32).toString("hex");
}

function requireCsrf(req, _res, next) {
  const expected = req.session?.csrfToken;
  const received = req.get("X-CSRF-Token");
  if (
    !expected ||
    typeof received !== "string" ||
    !/^[a-f0-9]{64}$/.test(received) ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))
  ) {
    return next(httpError(403, "Invalid CSRF token"));
  }
  next();
}

const requireAuth = asyncRoute(async (req, _res, next) => {
  if (!req.session?.userId) throw httpError(401, "Authentication required");
  const user = await findUserById(req.session.userId);
  if (!user) throw httpError(401, "Authentication required");
  if (user.is_banned) throw httpError(403, "This account has been suspended");
  req.user = user;
  next();
});

const requireSystemAdmin = asyncRoute(async (req, _res, next) => {
  if (req.user.system_role !== "admin") throw httpError(403, "System administrator access required");
  next();
});

function requireServerRole(...allowedRoles) {
  return asyncRoute(async (req, _res, next) => {
    if (req.user.system_role === "admin") {
      req.serverRole = "owner";
      return next();
    }
    const result = await pool.query(
      "SELECT role FROM server_members WHERE server_id = $1 AND user_id = $2",
      [req.params.serverId, req.user.id]
    );
    if (!result.rowCount) throw httpError(403, "Server membership required");
    req.serverRole = result.rows[0].role;
    if (!allowedRoles.includes(req.serverRole)) throw httpError(403, "Insufficient server permissions");
    next();
  });
}

async function requireChannelMember(userId, channelId) {
  const result = await pool.query(
    `SELECT c.id, c.server_id
     FROM channels c
     LEFT JOIN server_members sm ON sm.server_id = c.server_id AND sm.user_id = $2
     JOIN users u ON u.id = $2
     WHERE c.id = $1 AND (sm.user_id IS NOT NULL OR u.system_role = 'admin')`,
    [channelId, userId]
  );
  if (!result.rowCount) throw httpError(404, "Channel not found");
  return result.rows[0];
}

function regenerateSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      req.session.csrfToken = createCsrfToken();
      req.session.save((saveError) => {
        if (saveError) return reject(saveError);
        resolve();
      });
    });
  });
}

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Try again later." },
});

app.get("/api/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, name: "beecord" });
}));

app.get("/api/auth/csrf", (req, res) => {
  if (!req.session.csrfToken) req.session.csrfToken = createCsrfToken();
  res.set("Cache-Control", "no-store");
  res.json({ csrfToken: req.session.csrfToken });
});

app.post("/api/auth/register", authRateLimit, requireCsrf, asyncRoute(async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
  const password = req.body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw httpError(400, "Enter a valid email address");
  }
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    throw httpError(400, "Username must be 3-24 letters, numbers, or underscores");
  }
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw httpError(400, "Password must be at least 12 characters and no more than 72 bytes");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  let userId;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(711204882)");
    const existingUsers = await client.query("SELECT 1 FROM users LIMIT 1");
    const systemRole = existingUsers.rowCount ? "user" : "admin";
    userId = crypto.randomUUID();
    await client.query(
      `INSERT INTO users (id, email, username, display_name, password_hash, system_role)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, email, username, username, passwordHash, systemRole]
    );
    if (systemRole === "admin") {
      await client.query(
        "INSERT INTO user_badges (user_id, badge_key) VALUES ($1, 'system_administrator')",
        [userId]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") throw httpError(409, "Email or username is already registered");
    throw error;
  } finally {
    client.release();
  }
  const user = await findUserById(userId);
  await regenerateSession(req, userId);
  res.status(201).json({ user: publicUser(user) });
}));

app.post("/api/auth/login", authRateLimit, requireCsrf, asyncRoute(async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body.password;
  const result = await pool.query(
    "SELECT id, password_hash FROM users WHERE LOWER(email) = $1",
    [email]
  );
  const user = result.rows[0];
  const validPassword = user && typeof password === "string"
    ? await bcrypt.compare(password, user.password_hash)
    : false;
  if (!validPassword) throw httpError(401, "Invalid email or password");
  const completeUser = await findUserById(user.id);
  if (completeUser.is_banned) throw httpError(403, "This account has been suspended");
  await regenerateSession(req, user.id);
  res.json({ user: publicUser(completeUser) });
}));

app.post("/api/auth/logout", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const userId = req.user.id;
  await new Promise((resolve, reject) => {
    req.session.destroy((error) => error ? reject(error) : resolve());
  });
  res.clearCookie("beecord.sid", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  });
  res.json({ ok: true });
  for (const socket of await io.in(`user:${userId}`).fetchSockets()) {
    socket.disconnect(true);
  }
}));

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ user: publicUser(req.user) });
});

app.patch("/api/auth/profile", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const username = req.body.username === undefined
    ? req.user.username
    : typeof req.body.username === "string" ? req.body.username.trim() : "";
  const displayName = req.body.displayName === undefined
    ? req.user.display_name
    : typeof req.body.displayName === "string" ? req.body.displayName.trim() : "";
  const aboutMe = req.body.aboutMe === undefined
    ? req.user.about_me
    : typeof req.body.aboutMe === "string" ? req.body.aboutMe.trim() : null;
  const customStatus = req.body.customStatus === undefined
    ? req.user.custom_status
    : typeof req.body.customStatus === "string" ? req.body.customStatus.trim() : null;
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    throw httpError(400, "Username must be 3-24 letters, numbers, or underscores");
  }
  if (!validText(displayName, 32)) throw httpError(400, "Display name must be 1-32 characters");
  if (aboutMe === null || aboutMe.length > 500) throw httpError(400, "About me must be no more than 500 characters");
  if (customStatus === null || customStatus.length > 128) throw httpError(400, "Status must be no more than 128 characters");
  const avatarUrl = req.body.avatarUrl === undefined
    ? req.user.avatar_url
    : optionalHttpsUrl(req.body.avatarUrl, "Avatar URL");
  const bannerUrl = req.body.bannerUrl === undefined
    ? req.user.banner_url
    : optionalHttpsUrl(req.body.bannerUrl, "Banner URL");
  try {
    await pool.query(
      `UPDATE users
       SET username = $1, display_name = $2, about_me = $3, avatar_url = $4,
           banner_url = $5, custom_status = $6
       WHERE id = $7`,
      [username, displayName, aboutMe, avatarUrl, bannerUrl, customStatus, req.user.id]
    );
    req.user = await findUserById(req.user.id);
    const presence = onlineSockets.get(req.user.id);
    if (presence) {
      presence.user = publicUser(req.user);
      for (const socket of await io.in(`user:${req.user.id}`).fetchSockets()) {
        socket.data.user = presence.user;
      }
      io.emit("users", presenceList());
    }
    res.json({ user: publicUser(req.user) });
  } catch (error) {
    if (error.code === "23505") throw httpError(409, "Username is already taken");
    throw error;
  }
}));

app.get("/api/users/:userId/profile", requireAuth, asyncRoute(async (req, res) => {
  const user = await findUserById(req.params.userId);
  if (!user) throw httpError(404, "User not found");
  res.set("Cache-Control", "no-store");
  res.json({ user: publicProfile(user) });
}));

app.get("/api/users", requireAuth, (_req, res) => {
  res.json([...onlineSockets.entries()].map(([id, entry]) => ({
    id,
    username: entry.user.username,
    displayName: entry.user.displayName,
    avatarUrl: entry.user.avatarUrl,
    status: "online",
  })));
});

app.get("/api/admin/users", requireAuth, requireSystemAdmin, asyncRoute(async (_req, res) => {
  const result = await pool.query(`${publicUserQuery} ORDER BY u.created_at, u.id`);
  res.json(result.rows.map((user) => ({
    ...publicUser(user),
    isBanned: user.is_banned,
  })));
}));

app.get("/api/admin/badges", requireAuth, requireSystemAdmin, asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT key, name, description FROM badges WHERE key <> 'system_administrator' ORDER BY name"
  );
  res.json(result.rows);
}));

app.post("/api/admin/users/:userId/badges", requireAuth, requireCsrf, requireSystemAdmin, asyncRoute(async (req, res) => {
  const badgeKey = req.body.badgeKey;
  if (typeof badgeKey !== "string" || badgeKey === "system_administrator") {
    throw httpError(400, "Invalid badge");
  }
  const badge = await pool.query("SELECT key FROM badges WHERE key = $1", [badgeKey]);
  if (!badge.rowCount) throw httpError(404, "Badge not found");
  const target = await pool.query("SELECT id FROM users WHERE id = $1", [req.params.userId]);
  if (!target.rowCount) throw httpError(404, "User not found");
  await pool.query(
    `INSERT INTO user_badges (user_id, badge_key, awarded_by)
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [req.params.userId, badgeKey, req.user.id]
  );
  res.json({ ok: true });
}));

app.delete("/api/admin/users/:userId/badges/:badgeKey", requireAuth, requireCsrf, requireSystemAdmin, asyncRoute(async (req, res) => {
  if (req.params.badgeKey === "system_administrator") {
    throw httpError(403, "The System Administrator badge is tied to the system role");
  }
  const result = await pool.query(
    "DELETE FROM user_badges WHERE user_id = $1 AND badge_key = $2",
    [req.params.userId, req.params.badgeKey]
  );
  if (!result.rowCount) throw httpError(404, "Badge assignment not found");
  res.json({ ok: true });
}));

app.post("/api/admin/users/:userId/ban", requireAuth, requireCsrf, requireSystemAdmin, asyncRoute(async (req, res) => {
  if (req.params.userId === req.user.id) throw httpError(400, "You cannot suspend your own account");
  const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";
  if (reason.length > 300) throw httpError(400, "Suspension reason must be no more than 300 characters");
  const target = await pool.query("SELECT system_role FROM users WHERE id = $1", [req.params.userId]);
  if (!target.rowCount) throw httpError(404, "User not found");
  if (target.rows[0].system_role === "admin") throw httpError(403, "System administrators cannot be suspended here");
  await pool.query(
    `INSERT INTO system_user_bans (user_id, actor_id, reason)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
     SET actor_id = EXCLUDED.actor_id, reason = EXCLUDED.reason, created_at = NOW()`,
    [req.params.userId, req.user.id, reason]
  );
  for (const socket of await io.in(`user:${req.params.userId}`).fetchSockets()) {
    socket.disconnect(true);
  }
  res.json({ ok: true });
}));

app.delete("/api/admin/users/:userId/ban", requireAuth, requireCsrf, requireSystemAdmin, asyncRoute(async (req, res) => {
  const result = await pool.query(
    "DELETE FROM system_user_bans WHERE user_id = $1",
    [req.params.userId]
  );
  if (!result.rowCount) throw httpError(404, "Suspension not found");
  res.json({ ok: true });
}));

app.get("/api/servers", requireAuth, asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT s.id, s.name, s.description, s.owner_id, s.created_at,
            ARRAY_AGG(sm.user_id ORDER BY sm.joined_at) AS member_ids,
            CASE WHEN $2 = 'admin' THEN 'owner'
                 ELSE MAX(sm.role) FILTER (WHERE sm.user_id = $1)
            END AS current_role
     FROM servers s
     JOIN server_members sm ON sm.server_id = s.id
     WHERE $2 = 'admin' OR EXISTS (
       SELECT 1 FROM server_members mine
       WHERE mine.server_id = s.id AND mine.user_id = $1
     )
     GROUP BY s.id
     ORDER BY s.created_at`,
    [req.user.id, req.user.system_role]
  );
  res.json(result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    ownerId: row.owner_id,
    memberIds: row.member_ids,
    currentRole: row.current_role,
    createdAt: row.created_at,
  })));
}));

app.post("/api/servers", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  if (!validText(name, 100) || description.length > 2000) throw httpError(400, "Invalid server details");
  const client = await pool.connect();
  const serverId = crypto.randomUUID();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO servers (id, name, description, owner_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, description, owner_id, created_at`,
      [serverId, name, description, req.user.id]
    );
    await client.query(
      "INSERT INTO server_members (server_id, user_id, role) VALUES ($1, $2, 'owner')",
      [serverId, req.user.id]
    );
    await client.query(
      `INSERT INTO channels (id, server_id, name, topic)
       VALUES ($1, $2, 'general', 'Welcome to your server')`,
      [crypto.randomUUID(), serverId]
    );
    await client.query("COMMIT");
    const serverRow = result.rows[0];
    res.status(201).json({
      id: serverRow.id,
      name: serverRow.name,
      description: serverRow.description,
      ownerId: serverRow.owner_id,
      memberIds: [req.user.id],
      currentRole: "owner",
      createdAt: serverRow.created_at,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

app.get("/api/servers/:serverId/channels", requireAuth, requireServerRole("owner", "admin", "moderator", "member"), asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT id, server_id, name, type, topic, created_at
     FROM channels WHERE server_id = $1 ORDER BY created_at`,
    [req.params.serverId]
  );
  res.json(result.rows.map((row) => ({
    id: row.id,
    serverId: row.server_id,
    name: row.name,
    type: row.type,
    topic: row.topic,
    createdAt: row.created_at,
  })));
}));

app.post("/api/servers/:serverId/channels", requireAuth, requireCsrf, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const topic = typeof req.body.topic === "string" ? req.body.topic.trim() : "";
  const type = req.body.type || "text";
  if (!validText(name, 100) || topic.length > 500 || !["text", "voice"].includes(type)) {
    throw httpError(400, "Invalid channel details");
  }
  const result = await pool.query(
    `INSERT INTO channels (id, server_id, name, type, topic)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, server_id, name, type, topic, created_at`,
    [crypto.randomUUID(), req.params.serverId, name, type, topic]
  );
  const row = result.rows[0];
  res.status(201).json({
    id: row.id,
    serverId: row.server_id,
    name: row.name,
    type: row.type,
    topic: row.topic,
    createdAt: row.created_at,
  });
}));

app.get("/api/channels/:channelId/messages", requireAuth, asyncRoute(async (req, res) => {
  await requireChannelMember(req.user.id, req.params.channelId);
  const result = await pool.query(
    `SELECT m.id, m.channel_id, m.user_id, u.username, u.display_name, u.avatar_url, m.content, m.created_at
     FROM channel_messages m JOIN users u ON u.id = m.user_id
     WHERE m.channel_id = $1 ORDER BY m.created_at DESC LIMIT 100`,
    [req.params.channelId]
  );
  res.json(result.rows.reverse().map((row) => ({
    id: row.id,
    channelId: row.channel_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url,
    content: row.content,
    createdAt: row.created_at,
  })));
}));

app.delete("/api/channels/:channelId/messages/:messageId", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const channel = await requireChannelMember(req.user.id, req.params.channelId);
  const result = await pool.query(
    `SELECT m.user_id, sm.role
     FROM channel_messages m
     JOIN channels c ON c.id = m.channel_id
     LEFT JOIN server_members sm ON sm.server_id = c.server_id AND sm.user_id = $3
     WHERE m.id = $1 AND m.channel_id = $2`,
    [req.params.messageId, req.params.channelId, req.user.id]
  );
  if (!result.rowCount) throw httpError(404, "Message not found");
  const { user_id: authorId, role } = result.rows[0];
  if (authorId !== req.user.id && req.user.system_role !== "admin" && !["owner", "admin", "moderator"].includes(role)) {
    throw httpError(403, "Insufficient permissions to delete this message");
  }
  await pool.query("DELETE FROM channel_messages WHERE id = $1", [req.params.messageId]);
  io.to(`channel:${channel.id}`).emit("message_deleted", { messageId: req.params.messageId, channelId: channel.id });
  res.json({ ok: true });
}));

app.get("/api/dms", requireAuth, asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT id, lower_user_id, higher_user_id, created_at
     FROM direct_messages
     WHERE lower_user_id = $1 OR higher_user_id = $1
     ORDER BY created_at`,
    [req.user.id]
  );
  res.json(result.rows.map((row) => ({
    id: row.id,
    userIds: [row.lower_user_id, row.higher_user_id],
    createdAt: row.created_at,
  })));
}));

app.post("/api/dms", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const otherUserId = req.body.otherUserId;
  if (typeof otherUserId !== "string" || otherUserId === req.user.id) throw httpError(400, "Invalid user");
  const target = await pool.query("SELECT id FROM users WHERE id = $1", [otherUserId]);
  if (!target.rowCount) throw httpError(404, "User not found");
  const [lowerUserId, higherUserId] = [req.user.id, otherUserId].sort();
  const id = crypto.randomUUID();
  const result = await pool.query(
    `INSERT INTO direct_messages (id, lower_user_id, higher_user_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (lower_user_id, higher_user_id) DO UPDATE SET lower_user_id = EXCLUDED.lower_user_id
     RETURNING id, lower_user_id, higher_user_id, created_at`,
    [id, lowerUserId, higherUserId]
  );
  const row = result.rows[0];
  res.status(201).json({
    id: row.id,
    userIds: [row.lower_user_id, row.higher_user_id],
    createdAt: row.created_at,
  });
}));

app.get("/api/dms/:dmId/messages", requireAuth, asyncRoute(async (req, res) => {
  const conversation = await pool.query(
    `SELECT id FROM direct_messages
     WHERE id = $1 AND (lower_user_id = $2 OR higher_user_id = $2)`,
    [req.params.dmId, req.user.id]
  );
  if (!conversation.rowCount) throw httpError(404, "DM not found");
  const result = await pool.query(
    `SELECT m.id, m.dm_id, m.user_id, u.username, u.display_name, u.avatar_url, m.content, m.created_at
     FROM dm_messages m JOIN users u ON u.id = m.user_id
     WHERE m.dm_id = $1 ORDER BY m.created_at DESC LIMIT 100`,
    [req.params.dmId]
  );
  res.json(result.rows.reverse().map((row) => ({
    id: row.id,
    dmId: row.dm_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url,
    content: row.content,
    createdAt: row.created_at,
  })));
}));

app.get("/api/servers/:serverId/members", requireAuth, requireServerRole("owner", "admin", "moderator", "member"), asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.avatar_url, u.system_role, sm.role, sm.joined_at
     FROM server_members sm JOIN users u ON u.id = sm.user_id
     WHERE sm.server_id = $1 ORDER BY sm.joined_at`,
    [req.params.serverId]
  );
  res.json(result.rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url,
    systemRole: row.system_role,
    role: row.role,
    status: onlineSockets.has(row.id) ? "online" : "offline",
    joinedAt: row.joined_at,
  })));
}));

app.post("/api/servers/:serverId/invites", requireAuth, requireCsrf, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  const maxUses = req.body.maxUses ?? null;
  const expiresInHours = req.body.expiresInHours ?? 168;
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000)) {
    throw httpError(400, "maxUses must be between 1 and 10000");
  }
  if (!Number.isInteger(expiresInHours) || expiresInHours < 1 || expiresInHours > 8760) {
    throw httpError(400, "expiresInHours must be between 1 and 8760");
  }
  const code = crypto.randomBytes(18).toString("base64url");
  const result = await pool.query(
    `INSERT INTO server_invites (code, server_id, created_by, expires_at, max_uses)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 hour'), $5)
     RETURNING code, server_id, expires_at, max_uses`,
    [code, req.params.serverId, req.user.id, expiresInHours, maxUses]
  );
  res.status(201).json({
    code: result.rows[0].code,
    serverId: result.rows[0].server_id,
    expiresAt: result.rows[0].expires_at,
    maxUses: result.rows[0].max_uses,
  });
}));

app.post("/api/invites/:code/join", requireAuth, requireCsrf, asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inviteResult = await client.query(
      `SELECT code, server_id, expires_at, max_uses, uses
       FROM server_invites WHERE code = $1 FOR UPDATE`,
      [req.params.code]
    );
    if (!inviteResult.rowCount) throw httpError(404, "Invite not found");
    const invite = inviteResult.rows[0];
    if (invite.expires_at && new Date(invite.expires_at) <= new Date()) throw httpError(410, "Invite expired");
    if (invite.max_uses !== null && invite.uses >= invite.max_uses) throw httpError(410, "Invite has reached its use limit");
    const banned = await client.query(
      "SELECT 1 FROM server_bans WHERE server_id = $1 AND user_id = $2",
      [invite.server_id, req.user.id]
    );
    if (banned.rowCount) throw httpError(403, "You are banned from this server");
    const joined = await client.query(
      `INSERT INTO server_members (server_id, user_id, role)
       VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING RETURNING user_id`,
      [invite.server_id, req.user.id]
    );
    if (joined.rowCount) {
      await client.query("UPDATE server_invites SET uses = uses + 1 WHERE code = $1", [invite.code]);
    }
    await client.query("COMMIT");
    res.json({ serverId: invite.server_id, joined: Boolean(joined.rowCount) });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}));

const roleRank = { member: 1, moderator: 2, admin: 3, owner: 4 };

app.patch("/api/servers/:serverId/members/:userId/role", requireAuth, requireCsrf, requireServerRole("owner", "admin"), asyncRoute(async (req, res) => {
  const newRole = req.body.role;
  if (!["admin", "moderator", "member"].includes(newRole)) throw httpError(400, "Invalid role");
  if (req.serverRole !== "owner" && newRole === "admin") throw httpError(403, "Only the owner can assign admin roles");
  const targetResult = await pool.query(
    "SELECT role FROM server_members WHERE server_id = $1 AND user_id = $2",
    [req.params.serverId, req.params.userId]
  );
  if (!targetResult.rowCount) throw httpError(404, "Member not found");
  const targetRole = targetResult.rows[0].role;
  if (targetRole === "owner" || (req.serverRole !== "owner" && roleRank[targetRole] >= roleRank[req.serverRole])) {
    throw httpError(403, "Cannot change this member's role");
  }
  const result = await pool.query(
    `UPDATE server_members SET role = $1
     WHERE server_id = $2 AND user_id = $3
     RETURNING user_id, role`,
    [newRole, req.params.serverId, req.params.userId]
  );
  io.emit("server_member_updated", { serverId: req.params.serverId, userId: result.rows[0].user_id, role: result.rows[0].role });
  res.json({ userId: result.rows[0].user_id, role: result.rows[0].role });
}));

app.delete("/api/servers/:serverId/members/:userId", requireAuth, requireCsrf, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  const target = await pool.query(
    "SELECT role FROM server_members WHERE server_id = $1 AND user_id = $2",
    [req.params.serverId, req.params.userId]
  );
  if (!target.rowCount) throw httpError(404, "Member not found");
  if (
    target.rows[0].role === "owner" ||
    (req.serverRole !== "owner" && roleRank[target.rows[0].role] >= roleRank[req.serverRole])
  ) {
    throw httpError(403, "Cannot remove this member");
  }
  await pool.query("DELETE FROM server_members WHERE server_id = $1 AND user_id = $2", [req.params.serverId, req.params.userId]);
  await removeUserFromServerRooms(req.params.serverId, req.params.userId);
  io.emit("server_member_removed", { serverId: req.params.serverId, userId: req.params.userId });
  res.json({ ok: true });
}));

app.get("/api/servers/:serverId/bans", requireAuth, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.username, b.created_at
     FROM server_bans b JOIN users u ON u.id = b.user_id
     WHERE b.server_id = $1 ORDER BY b.created_at DESC`,
    [req.params.serverId]
  );
  res.json(result.rows.map((row) => ({
    id: row.id,
    username: row.username,
    bannedAt: row.created_at,
  })));
}));

app.post("/api/servers/:serverId/bans/:userId", requireAuth, requireCsrf, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  const userExists = await pool.query("SELECT 1 FROM users WHERE id = $1", [req.params.userId]);
  if (!userExists.rowCount) throw httpError(404, "User not found");
  const target = await pool.query(
    "SELECT role FROM server_members WHERE server_id = $1 AND user_id = $2",
    [req.params.serverId, req.params.userId]
  );
  if (target.rows[0]?.role === "owner" || (
    target.rowCount && req.serverRole !== "owner" &&
    roleRank[target.rows[0].role] >= roleRank[req.serverRole]
  )) {
    throw httpError(403, "Cannot ban this member");
  }
  if (req.params.userId === req.user.id) throw httpError(400, "You cannot ban yourself");
  await pool.query(
    `INSERT INTO server_bans (server_id, user_id, actor_id)
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [req.params.serverId, req.params.userId, req.user.id]
  );
  await pool.query("DELETE FROM server_members WHERE server_id = $1 AND user_id = $2", [req.params.serverId, req.params.userId]);
  await removeUserFromServerRooms(req.params.serverId, req.params.userId);
  io.emit("server_member_removed", { serverId: req.params.serverId, userId: req.params.userId });
  res.json({ ok: true });
}));

app.delete("/api/servers/:serverId/bans/:userId", requireAuth, requireCsrf, requireServerRole("owner", "admin", "moderator"), asyncRoute(async (req, res) => {
  await pool.query(
    "DELETE FROM server_bans WHERE server_id = $1 AND user_id = $2",
    [req.params.serverId, req.params.userId]
  );
  res.json({ ok: true });
}));

async function removeUserFromServerRooms(serverId, userId) {
  const channels = await pool.query("SELECT id FROM channels WHERE server_id = $1", [serverId]);
  const sockets = await io.in(`user:${userId}`).fetchSockets();
  for (const socket of sockets) {
    for (const channel of channels.rows) socket.leave(`channel:${channel.id}`);
  }
}

app.use("/api", (_req, _res, next) => next(httpError(404, "API endpoint not found")));
app.use((error, _req, res, _next) => {
  if (error.message === "Origin is not allowed") {
    return res.status(403).json({ error: "Origin is not allowed" });
  }
  if (!error.status || error.status >= 500) console.error("Request failed:", error);
  res.status(error.status || 500).json({
    error: error.status ? error.message : "Internal server error",
  });
});

io.use(async (socket, next) => {
  try {
    const origin = socket.handshake.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
      return next(new Error("Origin is not allowed"));
    }
    const userId = socket.request.session?.userId;
    if (!userId) return next(new Error("Authentication required"));
    const user = await findUserById(userId);
    if (!user || user.is_banned) return next(new Error("Authentication required"));
    socket.data.user = publicUser(user);
    next();
  } catch (error) {
    next(error);
  }
});

function presenceList() {
  return [...onlineSockets.entries()].map(([id, entry]) => ({
    id,
    username: entry.user.username,
    displayName: entry.user.displayName,
    avatarUrl: entry.user.avatarUrl,
    status: "online",
  }));
}

function enforceMessageLimit(userId) {
  const now = Date.now();
  const recent = (messageTimes.get(userId) || []).filter((timestamp) => now - timestamp < 10000);
  if (recent.length >= 10) throw httpError(429, "Message rate limit exceeded");
  recent.push(now);
  messageTimes.set(userId, recent);
}

io.on("connection", (socket) => {
  const user = socket.data.user;
  socket.join(`user:${user.id}`);
  const presence = onlineSockets.get(user.id) || { user, socketIds: new Set() };
  presence.socketIds.add(socket.id);
  onlineSockets.set(user.id, presence);
  io.emit("users", presenceList());

  socket.on("get_presence", () => socket.emit("users", presenceList()));

  socket.on("join_channel", async (channelId, acknowledge = () => {}) => {
    try {
      if (typeof channelId !== "string") throw httpError(400, "Invalid channel");
      await requireChannelMember(user.id, channelId);
      socket.join(`channel:${channelId}`);
      acknowledge({ ok: true });
    } catch (error) {
      acknowledge({ error: error.status ? error.message : "Unable to join channel" });
    }
  });

  socket.on("join_dm", async (dmId, acknowledge = () => {}) => {
    try {
      const result = await pool.query(
        `SELECT id FROM direct_messages WHERE id = $1
         AND (lower_user_id = $2 OR higher_user_id = $2)`,
        [dmId, user.id]
      );
      if (!result.rowCount) throw httpError(404, "DM not found");
      socket.join(`dm:${dmId}`);
      acknowledge({ ok: true });
    } catch (error) {
      acknowledge({ error: error.status ? error.message : "Unable to join DM" });
    }
  });

  socket.on("send_message", async (payload = {}, acknowledge = () => {}) => {
    try {
      const { channelId, content } = payload;
      if (typeof content !== "string" || !validText(content, 2000)) throw httpError(400, "Message must be 1-2000 characters");
      enforceMessageLimit(user.id);
      await requireChannelMember(user.id, channelId);
      const result = await pool.query(
        `INSERT INTO channel_messages (id, channel_id, user_id, content)
         VALUES ($1, $2, $3, $4)
         RETURNING id, channel_id, user_id, content, created_at`,
        [crypto.randomUUID(), channelId, user.id, content.trim()]
      );
      const row = result.rows[0];
      const message = {
        id: row.id,
        channelId: row.channel_id,
        userId: row.user_id,
        username: socket.data.user.username,
        displayName: socket.data.user.displayName,
        avatarUrl: socket.data.user.avatarUrl,
        content: row.content,
        createdAt: row.created_at,
      };
      io.to(`channel:${channelId}`).emit("new_message", message);
      acknowledge({ ok: true, message });
    } catch (error) {
      acknowledge({ error: error.status ? error.message : "Message could not be sent" });
    }
  });

  socket.on("send_dm", async (payload = {}, acknowledge = () => {}) => {
    try {
      const { dmId, content } = payload;
      if (typeof content !== "string" || !validText(content, 2000)) throw httpError(400, "Message must be 1-2000 characters");
      enforceMessageLimit(user.id);
      const conversation = await pool.query(
        `SELECT id FROM direct_messages WHERE id = $1
         AND (lower_user_id = $2 OR higher_user_id = $2)`,
        [dmId, user.id]
      );
      if (!conversation.rowCount) throw httpError(404, "DM not found");
      const result = await pool.query(
        `INSERT INTO dm_messages (id, dm_id, user_id, content)
         VALUES ($1, $2, $3, $4)
         RETURNING id, dm_id, user_id, content, created_at`,
        [crypto.randomUUID(), dmId, user.id, content.trim()]
      );
      const row = result.rows[0];
      const message = {
        id: row.id,
        dmId: row.dm_id,
        userId: row.user_id,
        username: socket.data.user.username,
        displayName: socket.data.user.displayName,
        avatarUrl: socket.data.user.avatarUrl,
        content: row.content,
        createdAt: row.created_at,
      };
      io.to(`dm:${dmId}`).emit("new_dm_message", { dmId, message });
      acknowledge({ ok: true, message });
    } catch (error) {
      acknowledge({ error: error.status ? error.message : "Message could not be sent" });
    }
  });

  socket.on("typing", async (payload = {}) => {
    const channelId = payload?.channelId;
    try {
      const lastTyping = typingTimes.get(user.id) || 0;
      if (Date.now() - lastTyping < 750) return;
      typingTimes.set(user.id, Date.now());
      await requireChannelMember(user.id, channelId);
      socket.to(`channel:${channelId}`).emit("typing", {
        channelId,
        userId: user.id,
        username: socket.data.user.username,
        displayName: socket.data.user.displayName,
      });
    } catch {
      socket.emit("operation_error", { error: "You cannot type in that channel" });
    }
  });

  socket.on("disconnect", () => {
    const presence = onlineSockets.get(user.id);
    if (presence) {
      presence.socketIds.delete(socket.id);
      if (!presence.socketIds.size) {
        onlineSockets.delete(user.id);
        messageTimes.delete(user.id);
        typingTimes.delete(user.id);
      }
    }
    io.emit("users", presenceList());
  });
});

async function startServer() {
  await migrate();
  const port = process.env.PORT || 4000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });
  console.log(`BeeCord server listening on port ${port}`);
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("BeeCord startup failed:", error);
    process.exitCode = 1;
  });
}

module.exports = { app, io, server, startServer };
