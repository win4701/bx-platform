
"use strict";

/**
 * BLOXIO WebSocket Hub
 *
 * Features:
 * - JWT authentication
 * - Public and private channel authorization
 * - Redis Pub/Sub across application instances
 * - Rate limiting
 * - Payload validation
 * - Backpressure protection
 * - Heartbeat and connection cleanup
 * - Explicit start/stop lifecycle
 */

const WebSocket = require("ws");
const jwt = require("jsonwebtoken");
const redis = require("../core/redis");
const config = require("../config");

/* =========================================================
   CONFIGURATION
========================================================= */

const WS_OPEN = WebSocket.OPEN ?? 1;
const MAX_PAYLOAD = 64 * 1024;
const MAX_CHANNEL_LENGTH = 96;
const MAX_CHANNELS_PER_CLIENT = 30;
const MAX_MESSAGES_PER_SECOND = 30;
const MAX_BUFFERED_BYTES = 1024 * 1024;

const HEARTBEAT_MS = Math.max(
  5000,
  Number(config.ws?.heartbeat) || 30000
);

const AUTH_CLOSE_CODE = 1008;
const REDIS_CHANNEL = "ws_events";

/* =========================================================
   STATE
========================================================= */

let wss = null;
let attachedServer = null;

let heartbeatTimer = null;
let subscriber = null;

let subscriberReady = false;
let subscriberStarting = null;

let shuttingDown = false;

const clients = new Map();
// ws -> client metadata

const channels = new Map();
// channel -> Set<WebSocket>

/* =========================================================
   UTILITIES
========================================================= */

function logError(scope, error) {
  console.error(
    `[BXS WS] ${scope}:`,
    error?.message || error
  );
}

function normalizeUserId(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const id = String(value).trim();

  return id && id.length <= 128
    ? id
    : null;
}

function validateChannel(channel) {
  if (typeof channel !== "string") {
    return null;
  }

  const value = channel.trim();

  if (
    !value ||
    value.length > MAX_CHANNEL_LENGTH ||
    !/^[a-zA-Z0-9:_-]+$/.test(value)
  ) {
    return null;
  }

  return value;
}

function safeStringify(value) {
  const result = JSON.stringify(value);

  if (typeof result !== "string") {
    throw new TypeError(
      "websocket_payload_not_serializable"
    );
  }

  return result;
}

/* =========================================================
   CHANNEL AUTHORIZATION
========================================================= */

function isPublicChannel(channel) {
  return (
    channel === "market" ||
    channel === "casino" ||
    channel === "mining" ||
    /^market:[A-Z0-9_]{2,30}$/.test(channel)
  );
}

function canSubscribe(meta, channel) {
  // Public market channels.
  if (isPublicChannel(channel)) {
    return true;
  }

  // Private channels must belong to the authenticated user.
  const match =
    /^(user|wallet|orders|notifications|account):([1-9]\d{0,18})$/
      .exec(channel);

  if (!match || !meta.userId) {
    return false;
  }

  return (
    normalizeUserId(match[2]) ===
    normalizeUserId(meta.userId)
  );
}

/* =========================================================
   SEND
========================================================= */

function send(ws, data) {
  if (!ws || ws.readyState !== WS_OPEN) {
    return false;
  }

  let message;

  try {
    message = safeStringify(data);
  } catch (error) {
    logError("serialize", error);
    return false;
  }

  if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
    cleanup(ws, true, 1013, "slow_consumer");
    return false;
  }

  try {
    ws.send(message, error => {
      if (error) {
        logError("send", error);

        cleanup(
          ws,
          true,
          1011,
          "send_failed"
        );
      }
    });

    return true;
  } catch (error) {
    logError("send", error);

    cleanup(
      ws,
      true,
      1011,
      "send_failed"
    );

    return false;
  }
}

/* =========================================================
   CLIENT REGISTRATION
========================================================= */

function attachClient(ws, req) {
  if (clients.has(ws)) {
    return clients.get(ws);
  }

  const meta = {
    userId: null,
    authenticated: false,

    channels: new Set(),

    messageCount: 0,
    windowStartedAt: Date.now(),

    connectedAt: Date.now(),
    lastActivityAt: Date.now(),

    remoteAddress:
      req?.socket?.remoteAddress || null
  };

  clients.set(ws, meta);

  ws.isAlive = true;

  ws.on("pong", () => {
    ws.isAlive = true;

    const current = clients.get(ws);

    if (current) {
      current.lastActivityAt = Date.now();
    }
  });

  ws.on("message", (message, isBinary) => {
    handleMessage(ws, message, isBinary);
  });

  ws.on("close", () => {
    cleanup(ws, false);
  });

  ws.on("error", error => {
    logError("socket", error);
    cleanup(ws, false);
  });

  return meta;
}

/* =========================================================
   RATE LIMIT
========================================================= */

function rateLimit(meta) {
  const now = Date.now();

  if (now - meta.windowStartedAt >= 1000) {
    meta.windowStartedAt = now;
    meta.messageCount = 0;
  }

  meta.messageCount += 1;
  meta.lastActivityAt = now;

  return meta.messageCount > MAX_MESSAGES_PER_SECOND;
}

/* =========================================================
   AUTHENTICATION
========================================================= */

function authenticate(ws, token) {
  const meta = clients.get(ws);

  if (!meta) {
    return false;
  }

  if (meta.authenticated) {
    send(ws, {
      type: "error",
      code: "already_authenticated"
    });

    return false;
  }

  const secret = config.security?.jwtSecret;

  if (
    typeof token !== "string" ||
    !token ||
    typeof secret !== "string" ||
    !secret
  ) {
    send(ws, {
      type: "auth_failed"
    });

    ws.close(
      AUTH_CLOSE_CODE,
      "authentication_failed"
    );

    return false;
  }

  try {
    const decoded = jwt.verify(token, secret);

    const userId = normalizeUserId(
      decoded?.id ?? decoded?.sub
    );

    if (!userId) {
      throw new Error("invalid_token_subject");
    }

    meta.userId = userId;
    meta.authenticated = true;

    send(ws, {
      type: "auth_success",
      userId
    });

    return true;

  } catch (error) {
    send(ws, {
      type: "auth_failed"
    });

    ws.close(
      AUTH_CLOSE_CODE,
      "authentication_failed"
    );

    return false;
  }
}

/* =========================================================
   SUBSCRIBE
========================================================= */

function subscribe(ws, rawChannel) {
  /*
   * Compatibility:
   * Supports both clients registered by startWS()
   * and external WebSocket clients used by marketWS.js.
   */

  const meta =
    clients.get(ws) || attachClient(ws);

  const channel = validateChannel(rawChannel);

  if (!meta || !channel) {
    send(ws, {
      type: "error",
      code: "invalid_channel"
    });

    return false;
  }

  if (!canSubscribe(meta, channel)) {
    send(ws, {
      type: "error",

      code: meta.authenticated
        ? "channel_forbidden"
        : "authentication_required",

      channel
    });

    return false;
  }

  if (
    !meta.channels.has(channel) &&
    meta.channels.size >= MAX_CHANNELS_PER_CLIENT
  ) {
    send(ws, {
      type: "error",
      code: "channel_limit_exceeded"
    });

    return false;
  }

  if (!channels.has(channel)) {
    channels.set(channel, new Set());
  }

  channels.get(channel).add(ws);
  meta.channels.add(channel);

  send(ws, {
    type: "subscribed",
    channel
  });

  return true;
}

/* =========================================================
   UNSUBSCRIBE
========================================================= */

function unsubscribe(ws, rawChannel) {
  const meta = clients.get(ws);
  const channel = validateChannel(rawChannel);

  if (!meta || !channel) {
    return false;
  }

  meta.channels.delete(channel);

  const members = channels.get(channel);

  if (members) {
    members.delete(ws);

    if (members.size === 0) {
      channels.delete(channel);
    }
  }

  send(ws, {
    type: "unsubscribed",
    channel
  });

  return true;
}

/* =========================================================
   MESSAGE HANDLER
========================================================= */

function handleMessage(
  ws,
  rawMessage,
  isBinary = false
) {
  const meta = clients.get(ws);

  if (!meta) {
    return;
  }

  if (rateLimit(meta)) {
    send(ws, {
      type: "error",
      code: "rate_limit_exceeded"
    });

    ws.close(
      1008,
      "rate_limit_exceeded"
    );

    return;
  }

  if (isBinary) {
    send(ws, {
      type: "error",
      code: "binary_messages_not_supported"
    });

    ws.close(
      1003,
      "text_messages_only"
    );

    return;
  }

  let data;

  try {
    const text = Buffer.isBuffer(rawMessage)
      ? rawMessage.toString("utf8")
      : String(rawMessage);

    if (
      Buffer.byteLength(text, "utf8") >
      MAX_PAYLOAD
    ) {
      send(ws, {
        type: "error",
        code: "message_too_large"
      });

      ws.close(
        1009,
        "message_too_large"
      );

      return;
    }

    data = JSON.parse(text);

  } catch (error) {
    send(ws, {
      type: "error",
      code: "invalid_json"
    });

    return;
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    send(ws, {
      type: "error",
      code: "invalid_message"
    });

    return;
  }

  switch (data.type) {
    case "auth":
      authenticate(ws, data.token);
      break;

    case "subscribe":
      subscribe(ws, data.channel);
      break;

    case "unsubscribe":
      unsubscribe(ws, data.channel);
      break;

    case "ping":
      send(ws, {
        type: "pong",
        timestamp: Date.now()
      });
      break;

    default:
      send(ws, {
        type: "error",
        code: "unknown_message_type"
      });
  }
}

/* =========================================================
   LOCAL BROADCAST
========================================================= */

function broadcast(channel, data) {
  const normalizedChannel =
    validateChannel(channel);

  if (!normalizedChannel) {
    throw new TypeError(
      "invalid_broadcast_channel"
    );
  }

  const members = channels.get(normalizedChannel);

  if (!members || members.size === 0) {
    return 0;
  }

  const envelope =
    data &&
    typeof data === "object" &&
    !Array.isArray(data)

      ? {
          ...data,
          channel: normalizedChannel
        }

      : {
          channel: normalizedChannel,
          data
        };

  const payload = safeStringify(envelope);

  let delivered = 0;

  for (const ws of [...members]) {
    if (ws.readyState !== WS_OPEN) {
      cleanup(ws, false);
      continue;
    }

    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      cleanup(
        ws,
        true,
        1013,
        "slow_consumer"
      );

      continue;
    }

    try {
      ws.send(payload, error => {
        if (error) {
          logError("broadcast_send", error);

          cleanup(
            ws,
            true,
            1011,
            "send_failed"
          );
        }
      });

      delivered += 1;

    } catch (error) {
      logError("broadcast_send", error);

      cleanup(
        ws,
        true,
        1011,
        "send_failed"
      );
    }
  }

  return delivered;
}

/* =========================================================
   SEND TO USER
========================================================= */

function sendToUser(userId, data) {
  const targetId = normalizeUserId(userId);

  if (!targetId) {
    return 0;
  }

  let delivered = 0;

  for (const [ws, meta] of clients) {
    if (
      meta.authenticated &&
      normalizeUserId(meta.userId) === targetId &&
      ws.readyState === WS_OPEN
    ) {
      if (send(ws, data)) {
        delivered += 1;
      }
    }
  }

  return delivered;
}

/* =========================================================
   CLEANUP
========================================================= */

function cleanup(
  ws,
  terminate = false,
  code = 1001,
  reason = "connection_closed"
) {
  const meta = clients.get(ws);

  if (meta) {
    for (const channel of meta.channels) {
      const members = channels.get(channel);

      if (members) {
        members.delete(ws);

        if (members.size === 0) {
          channels.delete(channel);
        }
      }
    }
  }

  clients.delete(ws);

  if (
    terminate &&
    ws &&
    ws.readyState !== WebSocket.CLOSED
  ) {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(code, reason);
      } else {
        ws.terminate();
      }
    } catch (error) {
      try {
        ws.terminate();
      } catch (_) {}
    }
  }
}

/* =========================================================
   REDIS PUB/SUB
========================================================= */

/*
 * ioredis requires a separate subscriber connection.
 * The publisher connection must remain available for publish().
 */

async function startRedisSubscriber() {
  if (subscriberReady) {
    return subscriber;
  }

  if (subscriberStarting) {
    return subscriberStarting;
  }

  subscriberStarting = (async () => {
    if (
      redis.subscriber &&
      typeof redis.subscriber.subscribe === "function"
    ) {
      subscriber = redis.subscriber;

    } else if (typeof redis.duplicate === "function") {
      subscriber = redis.duplicate();

    } else {
      throw new Error(
        "redis_subscriber_connection_unavailable"
      );
    }

    subscriber.on("message", (channel, message) => {
      if (channel !== REDIS_CHANNEL) {
        return;
      }

      try {
        const event = JSON.parse(message);

        if (
          !event ||
          typeof event.channel !== "string" ||
          !Object.prototype.hasOwnProperty.call(
            event,
            "payload"
          )
        ) {
          return;
        }

        broadcast(
          event.channel,
          event.payload
        );

      } catch (error) {
        logError("redis_message", error);
      }
    });

    subscriber.on("error", error => {
      subscriberReady = false;
      logError("redis_subscriber", error);
    });

    subscriber.on("ready", () => {
      // ioredis restores subscriptions after reconnect.
      subscriberReady = true;
    });

    subscriber.on("end", () => {
      subscriberReady = false;
    });

    await subscriber.subscribe(REDIS_CHANNEL);

    subscriberReady = true;

    console.log(
      "[BXS WS] Redis subscriber ready"
    );

    return subscriber;
  })();

  try {
    return await subscriberStarting;

  } finally {
    subscriberStarting = null;
  }
}

/* =========================================================
   REDIS PUBLISH
========================================================= */

async function publish(channel, payload) {
  const normalizedChannel =
    validateChannel(channel);

  if (!normalizedChannel) {
    throw new TypeError(
      "invalid_publish_channel"
    );
  }

  if (
    !redis ||
    typeof redis.publish !== "function"
  ) {
    throw new Error(
      "redis_publish_unavailable"
    );
  }

  const message = safeStringify({
    channel: normalizedChannel,
    payload
  });

  /*
   * Do not broadcast locally here.
   * The Redis subscriber delivers the event to every node,
   * including this node, exactly once.
   */

  return redis.publish(
    REDIS_CHANNEL,
    message
  );
}

/* =========================================================
   HEARTBEAT
========================================================= */

function heartbeat() {
  if (heartbeatTimer) {
    return;
  }

  heartbeatTimer = setInterval(() => {
    if (!wss || shuttingDown) {
      return;
    }

    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        cleanup(
          ws,
          true,
          1001,
          "heartbeat_timeout"
        );

        continue;
      }

      ws.isAlive = false;

      try {
        ws.ping();

      } catch (error) {
        logError("heartbeat", error);

        cleanup(
          ws,
          true,
          1011,
          "heartbeat_failed"
        );
      }
    }
  }, HEARTBEAT_MS);

  heartbeatTimer.unref?.();
}

/* =========================================================
   START WS SERVER
========================================================= */

function startWS(server) {
  if (!server || typeof server.on !== "function") {
    throw new TypeError(
      "valid_http_server_required"
    );
  }

  if (wss) {
    if (attachedServer === server) {
      return wss;
    }

    throw new Error(
      "websocket_server_already_started"
    );
  }

  shuttingDown = false;
  attachedServer = server;

  wss = new WebSocket.Server({
    server,
    maxPayload: MAX_PAYLOAD,
    perMessageDeflate: false,
    clientTracking: true
  });

  wss.on("connection", (ws, req) => {
    attachClient(ws, req);
  });

  wss.on("error", error => {
    logError("server", error);
  });

  heartbeat();

  /*
   * Keep startWS synchronous for compatibility
   * with existing server.js callers.
   */

  startRedisSubscriber().catch(error => {
    subscriberReady = false;
    logError("redis_subscriber_start", error);
  });

  console.log(
    "[BXS WS] WebSocket hub started"
  );

  return wss;
}

/* =========================================================
   STOP WS SERVER
========================================================= */

async function stopWS() {
  shuttingDown = true;

  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  for (const ws of [...clients.keys()]) {
    cleanup(ws, false);

    try {
      ws.terminate();
    } catch (_) {}
  }

  if (subscriber) {
    try {
      if (
        typeof subscriber.unsubscribe === "function"
      ) {
        await subscriber.unsubscribe(REDIS_CHANNEL);
      }

      if (
        subscriber !== redis &&
        typeof subscriber.quit === "function"
      ) {
        await subscriber.quit();
      }

    } catch (error) {
      logError(
        "redis_subscriber_stop",
        error
      );
    }
  }

  subscriber = null;
  subscriberReady = false;
  subscriberStarting = null;

  if (wss) {
    const current = wss;

    wss = null;
    attachedServer = null;

    await new Promise(resolve => {
      try {
        current.close(() => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  channels.clear();
  clients.clear();

  return {
    stopped: true
  };
}

/* =========================================================
   STATISTICS
========================================================= */

function getStats() {
  const channelStats = {};

  for (const [name, members] of channels) {
    channelStats[name] = members.size;
  }

  return {
    running: Boolean(wss) && !shuttingDown,

    clients: clients.size,

    authenticatedClients: [
      ...clients.values()
    ].filter(meta => meta.authenticated).length,

    channels: channelStats,

    redisSubscriberReady: subscriberReady,

    uptimeSeconds: Math.floor(process.uptime()),

    memory: process.memoryUsage()
  };
}

/* =========================================================
   SYSTEM EVENTS
========================================================= */

function broadcastMarket(data) {
  return publish("market", data);
}

function broadcastCasino(data) {
  return publish("casino", data);
}

function broadcastMining(data) {
  return publish("mining", data);
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  startWS,
  stopWS,

  broadcast,
  publish,

  subscribe,
  unsubscribe,

  sendToUser,

  broadcastMarket,
  broadcastCasino,
  broadcastMining,

  getStats
};
