const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const supertest = require("supertest");
const { io: connectSocket } = require("socket.io-client");

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL must point to an isolated PostgreSQL test database");
}
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test-session-secret-that-is-long-enough";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const { app, io, server } = require("../index");
const { migrate, pool } = require("../db");

let origin;
let firstAccount;
let secondAccount;
let firstUsername;
let firstAgent;
let secondAgent;

async function getCsrf(agent) {
  const response = await agent.get("/api/auth/csrf").expect(200);
  return response.body.csrfToken;
}

async function register(agent, username) {
  const csrfToken = await getCsrf(agent);
  const response = await agent
    .post("/api/auth/register")
    .set("X-CSRF-Token", csrfToken)
    .send({
      email: `${username}.${crypto.randomUUID()}@example.test`,
      username,
      password: "A-long-test-password-2026",
    })
    .expect(201);
  return { user: response.body.user, cookie: response.headers["set-cookie"][0].split(";")[0] };
}

async function postWithCsrf(agent, path, body, status = 200) {
  const csrfToken = await getCsrf(agent);
  return agent
    .post(path)
    .set("X-CSRF-Token", csrfToken)
    .send(body)
    .expect(status);
}

async function patchWithCsrf(agent, path, body, status = 200) {
  const csrfToken = await getCsrf(agent);
  return agent
    .patch(path)
    .set("X-CSRF-Token", csrfToken)
    .send(body)
    .expect(status);
}

async function putWithCsrf(agent, path, body, status = 200) {
  const csrfToken = await getCsrf(agent);
  return agent
    .put(path)
    .set("X-CSRF-Token", csrfToken)
    .send(body)
    .expect(status);
}

async function deleteWithCsrf(agent, path, status = 200) {
  const csrfToken = await getCsrf(agent);
  return agent
    .delete(path)
    .set("X-CSRF-Token", csrfToken)
    .expect(status);
}

function connectAuthenticatedSocket(cookie) {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(origin, {
      extraHeaders: { Cookie: cookie },
      transports: ["websocket"],
      reconnection: false,
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out connecting authenticated socket"));
    }, 5000);
    socket.once("connect", () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      reject(error);
    });
  });
}

function rejectedSocket(cookie, requestOrigin) {
  return new Promise((resolve, reject) => {
    const extraHeaders = {};
    if (cookie) extraHeaders.Cookie = cookie;
    if (requestOrigin) extraHeaders.Origin = requestOrigin;
    const socket = connectSocket(origin, {
      extraHeaders,
      transports: ["websocket"],
      reconnection: false,
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out checking rejected socket"));
    }, 5000);
    socket.once("connect", () => {
      clearTimeout(timeout);
      socket.close();
      reject(new Error("Unexpected socket connection"));
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      resolve(error);
    });
  });
}

function emitAck(socket, event, ...args) {
  return new Promise((resolve) => socket.emit(event, ...args, resolve));
}

before(async () => {
  await migrate();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  firstAgent = supertest.agent(app);
  secondAgent = supertest.agent(app);
  const suffix = crypto.randomUUID().slice(0, 8);
  firstUsername = `bee${suffix}`;
  firstAccount = await register(firstAgent, firstUsername);
  secondAccount = await register(secondAgent, `honey${suffix}`);
});

after(async () => {
  await new Promise((resolve) => io.close(resolve));
  await pool.end();
});

test("registration creates a session and protected routes reject anonymous access", async () => {
  assert.equal(firstAccount.user.username, firstUsername);
  assert.equal(firstAccount.user.systemRole, "admin");
  assert(firstAccount.user.badges.some((badge) => badge.key === "system_administrator"));
  assert.equal(secondAccount.user.systemRole, "user");
  await supertest(app).get("/api/auth/me").expect(401);
  await firstAgent.get("/api/auth/me").expect(200, {
    user: firstAccount.user,
  });

  const loginAgent = supertest.agent(app);
  const csrfToken = await getCsrf(loginAgent);
  const loginResponse = await loginAgent
    .post("/api/auth/login")
    .set("X-CSRF-Token", csrfToken)
    .send({ email: firstAccount.user.email, password: "A-long-test-password-2026" })
    .expect(200);
  assert.equal(loginResponse.body.user.id, firstAccount.user.id);
  await loginAgent.get("/api/auth/me").expect(200);
});

test("profile fields are editable and public profiles do not expose email addresses", async () => {
  const server = await postWithCsrf(firstAgent, "/api/servers", {
    name: "Profile Test Hive",
    description: "Profile socket test",
  }, 201);
  const channels = await firstAgent.get(`/api/servers/${server.body.id}/channels`).expect(200);
  const socket = await connectAuthenticatedSocket(firstAccount.cookie);
  try {
    await emitAck(socket, "join_channel", channels.body[0].id);
    const update = await patchWithCsrf(firstAgent, "/api/auth/profile", {
      username: firstUsername,
      displayName: "Honey Bee",
      aboutMe: "Building a better hive.",
      customStatus: "Buzzing along",
      avatarUrl: "https://images.example.test/avatar.png",
      bannerUrl: "https://images.example.test/banner.png",
    });
    assert.equal(update.body.user.displayName, "Honey Bee");
    assert.equal(update.body.user.aboutMe, "Building a better hive.");
    assert.equal(update.body.user.avatarUrl, "https://images.example.test/avatar.png");
    assert(update.body.user.badges.some((badge) => badge.key === "system_administrator"));

    const sent = await emitAck(socket, "send_message", {
      channelId: channels.body[0].id,
      content: "Profile changed",
    });
    assert.equal(sent.message.displayName, "Honey Bee");
    assert.equal(sent.message.avatarUrl, "https://images.example.test/avatar.png");

    const profile = await secondAgent.get(`/api/users/${firstAccount.user.id}/profile`).expect(200);
    assert.equal(profile.body.user.displayName, "Honey Bee");
    assert.equal(profile.body.user.customStatus, "Buzzing along");
    assert.equal("email" in profile.body.user, false);

    await patchWithCsrf(firstAgent, "/api/auth/profile", {
      username: firstUsername,
      displayName: "Honey Bee",
      avatarUrl: "http://insecure.example.test/avatar.png",
    }, 400);
  } finally {
    socket.close();
  }
});

test("first account has system administration and can moderate users and badges", async () => {
  await secondAgent.get("/api/admin/users").expect(403);
  await postWithCsrf(secondAgent, `/api/admin/users/${firstAccount.user.id}/badges`, {
    badgeKey: "community_helper",
  }, 403);
  const initialUsers = await firstAgent.get("/api/admin/users").expect(200);
  assert(initialUsers.body.some((account) => account.id === firstAccount.user.id && account.systemRole === "admin"));
  await postWithCsrf(firstAgent, `/api/admin/users/${firstAccount.user.id}/ban`, {}, 400);
  await deleteWithCsrf(firstAgent, `/api/admin/users/${firstAccount.user.id}/badges/system_administrator`, 403);

  const secondServer = await postWithCsrf(secondAgent, "/api/servers", {
    name: "Another Hive",
    description: "Owned by a regular account",
  }, 201);
  const adminServers = await firstAgent.get("/api/servers").expect(200);
  assert(adminServers.body.some((server) => server.id === secondServer.body.id));
  await firstAgent.get(`/api/servers/${secondServer.body.id}/channels`).expect(200);

  await postWithCsrf(firstAgent, `/api/admin/users/${secondAccount.user.id}/badges`, {
    badgeKey: "community_helper",
  });
  const secondProfile = await firstAgent.get(`/api/users/${secondAccount.user.id}/profile`).expect(200);
  assert(secondProfile.body.user.badges.some((badge) => badge.key === "community_helper"));
  await deleteWithCsrf(firstAgent, `/api/admin/users/${secondAccount.user.id}/badges/community_helper`);

  await postWithCsrf(firstAgent, `/api/admin/users/${secondAccount.user.id}/ban`, {
    reason: "Integration test",
  });
  await secondAgent.get("/api/auth/me").expect(403);
  const bannedLogin = supertest.agent(app);
  const loginCsrf = await getCsrf(bannedLogin);
  await bannedLogin
    .post("/api/auth/login")
    .set("X-CSRF-Token", loginCsrf)
    .send({ email: secondAccount.user.email, password: "A-long-test-password-2026" })
    .expect(403);
  await deleteWithCsrf(firstAgent, `/api/admin/users/${secondAccount.user.id}/ban`);
  await secondAgent.get("/api/auth/me").expect(200);
});

test("registration rejects invalid CSRF and duplicate credentials", async () => {
  await supertest(app)
    .post("/api/auth/register")
    .send({ email: "attacker@example.test", username: "attacker", password: "A-long-test-password-2026" })
    .expect(403);

  await postWithCsrf(firstAgent, "/api/auth/register", {
    email: firstAccount.user.email,
    username: "anothername",
    password: "A-long-test-password-2026",
  }, 409);
});

test("socket connections require an authenticated session and trusted origin", async () => {
  const anonymousError = await rejectedSocket();
  assert.match(anonymousError.message, /Authentication required/);

  const originError = await rejectedSocket(firstAccount.cookie, "https://untrusted.example");
  assert.match(originError.message, /Origin is not allowed/);
});

test("login verifies the password and server identity is authoritative for messages", async () => {
  const loginAgent = supertest.agent(app);
  const csrfToken = await getCsrf(loginAgent);
  const loginResponse = await loginAgent
    .post("/api/auth/login")
    .set("X-CSRF-Token", csrfToken)
    .send({ email: firstAccount.user.email, password: "incorrect-password" })
    .expect(401);
  assert.equal(loginResponse.body.error, "Invalid email or password");

  const serverResponse = await postWithCsrf(firstAgent, "/api/servers", {
    name: "Test Hive",
    description: "Integration test server",
  }, 201);
  const serverId = serverResponse.body.id;
  const channels = await firstAgent.get(`/api/servers/${serverId}/channels`).expect(200);
  const channelId = channels.body[0].id;

  const invite = await postWithCsrf(firstAgent, `/api/servers/${serverId}/invites`, {}, 201);
  await secondAgent.get(`/api/servers/${serverId}/channels`).expect(403);
  await postWithCsrf(secondAgent, `/api/invites/${invite.body.code}/join`, {});
  await secondAgent.get(`/api/servers/${serverId}/channels`).expect(200);
  await postWithCsrf(secondAgent, `/api/servers/${serverId}/categories`, {
    name: "Hangout",
  }, 403);
  const category = await postWithCsrf(firstAgent, `/api/servers/${serverId}/categories`, {
    name: "Hangout",
  }, 201);
  const voiceChannel = await postWithCsrf(firstAgent, `/api/servers/${serverId}/channels`, {
    name: "voice-lounge",
    type: "voice",
    categoryId: category.body.id,
  }, 201);
  await patchWithCsrf(firstAgent, `/api/servers/${serverId}/channels/${voiceChannel.body.id}`, {
    name: "voice-chat",
    categoryId: category.body.id,
  });
  const roleList = await firstAgent.get(`/api/servers/${serverId}/roles`).expect(200);
  const memberRole = roleList.body.roles.find((role) => role.baseRole === "member");
  assert(memberRole);
  assert.equal(roleList.body.permissions.manageRoles, true);
  assert.equal(roleList.body.roles.find((role) => role.baseRole === "member").permissions.includes("manage_channels"), false);
  const channelManager = await postWithCsrf(firstAgent, `/api/servers/${serverId}/roles`, {
    name: "Channel Manager",
    color: "#22c55e",
    permissions: ["manage_channels"],
  }, 201);
  await postWithCsrf(firstAgent, `/api/servers/${serverId}/members/${secondAccount.user.id}/roles/${channelManager.body.id}`, {});
  const memberCategory = await postWithCsrf(secondAgent, `/api/servers/${serverId}/categories`, {
    name: "Member managed",
  }, 201);
  const roleManagedChannels = await secondAgent.get(`/api/servers/${serverId}/channels`).expect(200);
  assert(roleManagedChannels.body.every((channel) => channel.permissions.manageChannels));
  await putWithCsrf(firstAgent, `/api/servers/${serverId}/permission-overrides`, {
    scopeType: "channel",
    scopeId: roleManagedChannels.body.find((channel) => channel.name === "general").id,
    roleId: memberRole.id,
    allowPermissions: ["manage_roles"],
    denyPermissions: [],
  }, 400);
  await putWithCsrf(firstAgent, `/api/servers/${serverId}/permission-overrides`, {
    scopeType: "channel",
    scopeId: roleManagedChannels.body.find((channel) => channel.name === "general").id,
    roleId: memberRole.id,
    allowPermissions: [],
    denyPermissions: ["send_messages"],
  });
  const categorizedChannels = await firstAgent.get(`/api/servers/${serverId}/channels`).expect(200);
  assert(categorizedChannels.body.some((channel) => (
    channel.id === voiceChannel.body.id && channel.name === "voice-chat" && channel.categoryId === category.body.id
  )));
  assert.equal(memberCategory.body.name, "Member managed");
  await firstAgent.get(`/api/channels/${voiceChannel.body.id}/messages`).expect(400);

  const firstSocket = await connectAuthenticatedSocket(firstAccount.cookie);
  const secondSocket = await connectAuthenticatedSocket(secondAccount.cookie);
  try {
    assert.deepEqual(await emitAck(firstSocket, "join_voice", voiceChannel.body.id), {
      ok: true,
      participants: [],
      iceServers: [],
    });
    const secondJoined = new Promise((resolve) => firstSocket.once("voice_user_joined", resolve));
    const secondVoice = await emitAck(secondSocket, "join_voice", voiceChannel.body.id);
    assert(secondVoice.participants.some((participant) => participant.id === firstAccount.user.id));
    assert.equal((await secondJoined).id, secondAccount.user.id);
    const relayedSignal = new Promise((resolve) => firstSocket.once("voice_signal", resolve));
    secondSocket.emit("voice_signal", {
      toUserId: firstAccount.user.id,
      signal: { description: { type: "offer", sdp: "test-offer" } },
    });
    const receivedSignal = await relayedSignal;
    assert.equal(receivedSignal.fromUserId, secondAccount.user.id);
    assert.equal(receivedSignal.signal.description.sdp, "test-offer");

    assert.deepEqual(await emitAck(firstSocket, "join_channel", channelId), { ok: true });
    assert.deepEqual(await emitAck(secondSocket, "join_channel", channelId), { ok: true });
    const deniedMessage = await emitAck(secondSocket, "send_message", {
      channelId,
      content: "This role is explicitly denied here",
    });
    assert.equal(deniedMessage.error, "Insufficient server permissions");
    const sent = await emitAck(firstSocket, "send_message", {
      channelId,
      userId: secondAccount.user.id,
      username: "spoofed",
      content: "Authenticated message",
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.message.userId, firstAccount.user.id);
    assert.equal(sent.message.username, firstUsername);
    assert.equal(sent.message.content, "Authenticated message");

    const messages = await secondAgent.get(`/api/channels/${channelId}/messages`).expect(200);
    assert.equal(messages.body.length, 1);
    assert.equal(messages.body[0].userId, firstAccount.user.id);
    await deleteWithCsrf(secondAgent, `/api/channels/${channelId}/messages/${sent.message.id}`, 403);
    await deleteWithCsrf(firstAgent, `/api/channels/${channelId}/messages/${sent.message.id}`);
    await secondAgent.get(`/api/channels/${channelId}/messages`).expect(200, []);

    const dm = await postWithCsrf(firstAgent, "/api/dms", {
      otherUserId: secondAccount.user.id,
    }, 201);
    assert.deepEqual(await emitAck(firstSocket, "join_dm", dm.body.id), { ok: true });
    assert.deepEqual(await emitAck(secondSocket, "join_dm", dm.body.id), { ok: true });
    const dmSent = await emitAck(firstSocket, "send_dm", {
      dmId: dm.body.id,
      userId: secondAccount.user.id,
      username: "spoofed",
      content: "Private authenticated message",
    });
    assert.equal(dmSent.message.userId, firstAccount.user.id);
    const dmMessages = await secondAgent.get(`/api/dms/${dm.body.id}/messages`).expect(200);
    assert.equal(dmMessages.body[0].username, firstUsername);

    await postWithCsrf(firstAgent, `/api/servers/${serverId}/bans/${secondAccount.user.id}`, {}, 200);
    await secondAgent.get(`/api/servers/${serverId}/channels`).expect(403);
    await postWithCsrf(secondAgent, `/api/invites/${invite.body.code}/join`, {}, 403);
    await deleteWithCsrf(firstAgent, `/api/servers/${serverId}/bans/${secondAccount.user.id}`);
    await postWithCsrf(secondAgent, `/api/invites/${invite.body.code}/join`);
    await secondAgent.get(`/api/servers/${serverId}/channels`).expect(200);
  } finally {
    firstSocket.close();
    secondSocket.close();
  }
});
