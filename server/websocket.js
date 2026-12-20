import { createRequire } from "module";
const require = createRequire(import.meta.url);
const allowedWsOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
);
function isWsOriginAllowed(origin) {
  return Boolean(origin) && allowedWsOrigins.has(origin);
}


"use strict";

const WebSocket = require("ws");
const jwt = require("jsonwebtoken");
const http = require("http");
const crypto = require("crypto");

const DEFAULT_HEARTBEAT_INTERVAL = 30000;
const DEFAULT_MAX_PAYLOAD = 64 * 1024;
const DEFAULT_MAX_CLIENTS = 5000;

const CLIENT_STATES = Object.freeze({
  CONNECTING: "connecting",
  AUTHENTICATED: "authenticated",
  CLOSING: "closing",
  CLOSED: "closed",
});

let webSocketServer = null;
let heartbeatTimer = null;
let logger = console;
let authenticateToken = null;
let configuredMaxClients = DEFAULT_MAX_CLIENTS;

const clients = new Map();
const subscriptions = new Map();

function initialize(options = {}) {
  if (webSocketServer) {
    throw new Error("WebSocket server is already initialized");
  }

  const {
    server,
    path = "/ws",
    jwtSecret = process.env.JWT_SECRET,
    verifyClientToken,
    log = console,
    heartbeatInterval = DEFAULT_HEARTBEAT_INTERVAL,
    maxPayload = DEFAULT_MAX_PAYLOAD,
    maxClients = DEFAULT_MAX_CLIENTS,
  } = options;

  if (!server || !(server instanceof http.Server)) {
    throw new TypeError(
      "initialize() requires an existing Node.js HTTP server"
    );
  }

  if (typeof verifyClientToken === "function") {
    authenticateToken = verifyClientToken;
  } else {
    if (!jwtSecret || jwtSecret.length < 32) {
      throw new Error(
        "Provide verifyClientToken or a JWT_SECRET of at least 32 characters"
      );
    }

    authenticateToken = async (token) => {
      return jwt.verify(token, jwtSecret, {
        algorithms: ["HS256"],
        issuer: process.env.JWT_ISSUER || undefined,
        audience: process.env.JWT_AUDIENCE || undefined,
      });
    };
  }

  const validatedHeartbeat = Number(heartbeatInterval);
  const validatedPayload = Number(maxPayload);
  const validatedMaxClients = Number(maxClients);
  if (!Number.isInteger(validatedHeartbeat) || validatedHeartbeat < 1000 || validatedHeartbeat > 300000) {
    throw new RangeError("heartbeatInterval must be between 1000 and 300000 ms");
  }
  if (!Number.isInteger(validatedPayload) || validatedPayload < 1024 || validatedPayload > 10 * 1024 * 1024) {
    throw new RangeError("maxPayload must be between 1024 and 10485760 bytes");
  }
  if (!Number.isInteger(validatedMaxClients) || validatedMaxClients < 1 || validatedMaxClients > 100000) {
    throw new RangeError("maxClients must be between 1 and 100000");
  }
  if (typeof path !== "string" || !path.startsWith("/") || path.length > 200) {
    throw new TypeError("path must be a valid absolute WebSocket path");
  }
  configuredMaxClients = validatedMaxClients;
  logger = log && typeof log === "object" ? log : console;

  webSocketServer = new WebSocket.Server({
    server,
    path,
    maxPayload: validatedPayload,
    perMessageDeflate: false,
    clientTracking: false,
  });

  webSocketServer.on("connection", handleConnection);

  webSocketServer.on("error", (error) => {
    writeLog("error", "WebSocket server error", {
      error: error.message,
    });
  });

  heartbeatTimer = setInterval(() => {
    heartbeatClients();
  }, validatedHeartbeat);

  heartbeatTimer.unref?.();

  writeLog("info", "WebSocket server initialized", {
    path,
  });

  return module.exports;
}

function writeLog(level, message, metadata = {}) {
  try {
    if (typeof logger[level] === "function") {
      logger[level](message, metadata);
    }
  } catch {
    // Logging errors must not crash the WebSocket server.
  }
}

function handleConnection(socket, request) {
  if (clients.size >= configuredMaxClients) {
    socket.close(1013, "Server capacity reached");
    return;
  }

  const clientId = crypto.randomUUID();

  const client = {
    id: clientId,
    socket,
    state: CLIENT_STATES.CONNECTING,
    userId: null,
    role: null,
    subscriptions: new Set(),
    isAlive: true,
    connectedAt: new Date().toISOString(),
    remoteAddress: request.socket.remoteAddress || null,
  };

  clients.set(clientId, client);

  socket.on("pong", () => {
    client.isAlive = true;
  });

  socket.on("message", (data, isBinary) => {
    handleMessage(client, data, isBinary).catch((error) => {
      writeLog("warn", "WebSocket message handler failed", {
        clientId,
        error: error.message,
      });

      sendError(socket, "INTERNAL_ERROR", "Unable to process message");
    });
  });

  socket.on("close", () => {
    removeClient(clientId);
  });

  socket.on("error", (error) => {
    writeLog("warn", "WebSocket client error", {
      clientId,
      error: error.message,
    });

    removeClient(clientId);
  });

  send(socket, {
    type: "connection.established",
    clientId,
    timestamp: new Date().toISOString(),
    authenticationRequired: true,
  });
}

async function handleMessage(client, data, isBinary) {
  if (isBinary) {
    return closeClient(client, 1003, "Binary messages are unsupported");
  }

  let message;

  try {
    message = JSON.parse(data.toString("utf8"));
  } catch {
    sendError(client.socket, "INVALID_JSON", "Message must be valid JSON");
    return;
  }

  if (
    !message ||
    typeof message !== "object" ||
    Array.isArray(message) ||
    typeof message.type !== "string"
  ) {
    sendError(client.socket, "INVALID_MESSAGE", "Invalid message format");
    return;
  }

  if (client.state !== CLIENT_STATES.AUTHENTICATED) {
    if (message.type !== "auth") {
      sendError(
        client.socket,
        "AUTH_REQUIRED",
        "Authenticate before sending other messages"
      );
      return;
    }

    await authenticateClient(client, message.token);
    return;
  }

  switch (message.type) {
    case "ping":
      send(client.socket, {
        type: "pong",
        timestamp: new Date().toISOString(),
      });
      break;

    case "subscribe":
      subscribeClient(client, message.channel);
      break;

    case "unsubscribe":
      unsubscribeClient(client, message.channel);
      break;

    default:
      sendError(
        client.socket,
        "UNKNOWN_MESSAGE_TYPE",
        "Unsupported message type"
      );
  }
}

async function authenticateClient(client, token) {
  if (typeof token !== "string" || token.length > 8192) {
    sendError(
      client.socket,
      "INVALID_TOKEN",
      "A valid authentication token is required"
    );
    return;
  }

  try {
    const decoded = await authenticateToken(token);
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) {
      throw new Error("Invalid token payload");
    }

    const userId = decoded.id || decoded.sub || decoded.userId;

    if (!userId) {
      sendError(
        client.socket,
        "INVALID_TOKEN",
        "Token does not identify a user"
      );
      return;
    }

    if (String(userId).length > 128) {
      throw new Error("Invalid user identifier");
    }
    client.userId = String(userId);
    client.role = decoded.role || null;
    client.state = CLIENT_STATES.AUTHENTICATED;

    send(client.socket, {
      type: "auth.success",
      clientId: client.id,
      userId: client.userId,
      timestamp: new Date().toISOString(),
    });

    writeLog("info", "WebSocket client authenticated", {
      clientId: client.id,
      userId: client.userId,
    });
  } catch {
    sendError(
      client.socket,
      "AUTH_FAILED",
      "Authentication failed"
    );

    closeClient(client, 1008, "Authentication failed");
  }
}

function normalizeChannel(channel) {
  if (typeof channel !== "string") {
    return null;
  }

  const normalized = channel.trim();

  if (
    normalized.length < 1 ||
    normalized.length > 100 ||
    !/^[a-zA-Z0-9:_-]+$/.test(normalized)
  ) {
    return null;
  }

  return normalized;
}

function canSubscribe(client, channel) {
  // Users may subscribe to public channels and their own private channel.
  if (channel === "public:assets") {
    return true;
  }

  if (channel === "public:network") {
    return true;
  }

  if (channel.startsWith("user:")) {
    return channel === `user:${client.userId}`;
  }

  if (channel.startsWith("wallet:")) {
    // Wallet ownership must be checked by the application before allowing
    // subscriptions to wallet-specific data.
    return false;
  }

  if (channel.startsWith("admin:")) {
    return ["admin", "superadmin", "owner"].includes(
      String(client.role || "").toLowerCase()
    );
  }

  return false;
}

function subscribeClient(client, rawChannel) {
  const channel = normalizeChannel(rawChannel);

  if (!channel) {
    sendError(client.socket, "INVALID_CHANNEL", "Invalid channel");
    return;
  }

  if (!canSubscribe(client, channel)) {
    sendError(
      client.socket,
      "SUBSCRIPTION_DENIED",
      "You are not allowed to subscribe to this channel"
    );
    return;
  }

  if (client.subscriptions.has(channel)) {
    return;
  }

  client.subscriptions.add(channel);

  if (!subscriptions.has(channel)) {
    subscriptions.set(channel, new Set());
  }

  subscriptions.get(channel).add(client.id);

  send(client.socket, {
    type: "subscription.success",
    channel,
    timestamp: new Date().toISOString(),
  });
}

function unsubscribeClient(client, rawChannel) {
  const channel = normalizeChannel(rawChannel);

  if (!channel) {
    sendError(client.socket, "INVALID_CHANNEL", "Invalid channel");
    return;
  }

  removeSubscription(client, channel);

  send(client.socket, {
    type: "subscription.removed",
    channel,
    timestamp: new Date().toISOString(),
  });
}

function removeSubscription(client, channel) {
  client.subscriptions.delete(channel);

  const members = subscriptions.get(channel);

  if (!members) {
    return;
  }

  members.delete(client.id);

  if (members.size === 0) {
    subscriptions.delete(channel);
  }
}

function send(socket, payload) {
  if (socket.readyState !== WebSocket.OPEN) {
    return false;
  }

  try {
    socket.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function sendError(socket, code, message) {
  send(socket, {
    type: "error",
    error: {
      code,
      message,
    },
    timestamp: new Date().toISOString(),
  });
}

function publish(channel, event, payload = {}) {
  channel = normalizeChannel(channel);
  if (!channel || typeof event !== "string" || !/^[a-zA-Z0-9._:-]{1,100}$/.test(event)) {
    return 0;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return 0;
  if (!webSocketServer) {
    throw new Error("WebSocket server is not initialized");
  }

  const normalizedChannel = normalizeChannel(channel);

  if (!normalizedChannel) {
    throw new TypeError("Invalid channel");
  }

  if (typeof event !== "string" || event.length > 100) {
    throw new TypeError("Invalid event name");
  }

  const memberIds = subscriptions.get(normalizedChannel);

  if (!memberIds || memberIds.size === 0) {
    return 0;
  }

  const message = {
    type: "event",
    channel: normalizedChannel,
    event,
    payload,
    timestamp: new Date().toISOString(),
  };

  let delivered = 0;

  for (const clientId of memberIds) {
    const client = clients.get(clientId);

    if (
      client &&
      client.state === CLIENT_STATES.AUTHENTICATED &&
      send(client.socket, message)
    ) {
      delivered++;
    }
  }

  return delivered;
}

function publishToUser(userId, event, payload = {}) {
  if (userId === undefined || userId === null || String(userId).length > 128) return 0;
  const channel = `user:${String(userId)}`;

  return publish(channel, event, payload);
}

function heartbeatClients() {
  for (const client of clients.values()) {
    if (client.socket.readyState !== WebSocket.OPEN) {
      removeClient(client.id);
      continue;
    }

    if (!client.isAlive) {
      closeClient(client, 1001, "Heartbeat timeout");
      continue;
    }

    client.isAlive = false;

    try {
      client.socket.ping();
    } catch {
      closeClient(client, 1011, "Heartbeat failed");
    }
  }
}

function closeClient(client, code = 1000, reason = "Connection closed") {
  if (!client || !client.socket) {
    return;
  }

  client.state = CLIENT_STATES.CLOSING;

  try {
    if (
      client.socket.readyState === WebSocket.OPEN ||
      client.socket.readyState === WebSocket.CONNECTING
    ) {
      client.socket.close(code, reason);
    }
  } catch {
    try {
      client.socket.terminate();
    } catch {
      // Ignore errors while cleaning up a broken socket.
    }
  }
}

function removeClient(clientId) {
  const client = clients.get(clientId);

  if (!client) {
    return;
  }

  for (const channel of client.subscriptions) {
    removeSubscription(client, channel);
  }

  client.state = CLIENT_STATES.CLOSED;
  clients.delete(clientId);
}

function getStats() {
  let authenticatedClients = 0;

  for (const client of clients.values()) {
    if (client.state === CLIENT_STATES.AUTHENTICATED) {
      authenticatedClients++;
    }
  }

  return {
    initialized: Boolean(webSocketServer),
    totalClients: clients.size,
    authenticatedClients,
    channels: subscriptions.size,
  };
}

async function close() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  if (!webSocketServer) {
    return;
  }

  const server = webSocketServer;
  webSocketServer = null;

  for (const client of clients.values()) {
    closeClient(client, 1001, "Server shutting down");
  }

  await new Promise((resolve) => {
    server.close(() => resolve());
  });

  clients.clear();
  subscriptions.clear();
  authenticateToken = null;

  writeLog("info", "WebSocket server closed");
}

module.exports = {
  version: "4.2.0",
  initialize,
  publish,
  publishToUser,
  getStats,
  close,
};
