// backend/ws/wsHub.js
"use strict";

const WebSocket = require("ws");
const jwt = require("jsonwebtoken");
const config = require("../config");
const redis = require("../core/redis");

let wss = null;
let heartbeatTimer = null;

const clients = new Map();   // ws -> { channels: Set<string>, userId: string|null }
const channels = new Map();  // channel -> Set<ws>

function startWS(server) {
  if (wss) return wss;

  wss = new WebSocket.Server({ server });
  console.log("⚡ WS Hub started");

  wss.on("connection", (ws) => {
    clients.set(ws, {
      channels: new Set(),
      userId: null
    });

    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });
    ws.on("message", (msg) => handleMessage(ws, msg));
    ws.on("close", () => cleanup(ws));
    ws.on("error", () => cleanup(ws));
  });

  heartbeat();
  return wss;
}

function authenticate(ws, token) {
  const meta = clients.get(ws);
  if (!meta) return;

  try {
    const decoded = jwt.verify(String(token || ""), config.security.jwtSecret);
    meta.userId = decoded?.id != null ? String(decoded.id) : null;
    ws.userId = meta.userId;

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "auth_success" }));
    }
  } catch {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "auth_failed" }));
    }
    try {
      ws.close();
    } catch (_) {}
  }
}

function handleMessage(ws, msg) {
  try {
    const raw = typeof msg === "string" ? msg : msg.toString("utf8");
    const data = JSON.parse(raw);
    const meta = clients.get(ws);
    if (!meta || !data || typeof data !== "object") return;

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
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "pong" }));
        }
        break;
    }
  } catch (e) {
    console.error("[WS Hub] Message error:", e.message);
  }
}

function subscribe(ws, channel) {
  const ch = String(channel || "").trim();
  if (!ch) return;

  const meta = clients.get(ws);
  if (!meta) return;

  meta.channels.add(ch);
  if (!channels.has(ch)) {
    channels.set(ch, new Set());
  }
  channels.get(ch).add(ws);
}

function unsubscribe(ws, channel) {
  const ch = String(channel || "").trim();
  const meta = clients.get(ws);
  if (meta && ch) {
    meta.channels.delete(ch);
  }

  const set = channels.get(ch);
  if (set) {
    set.delete(ws);
    if (set.size === 0) {
      channels.delete(ch);
    }
  }
}

function broadcast(channel, data) {
  const set = channels.get(String(channel || ""));
  if (!set || !set.size) return;

  const msg = JSON.stringify({
    channel,
    ...(data && typeof data === "object" ? data : { payload: data })
  });

  set.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

function sendToUser(userId, data) {
  const targetId = String(userId ?? "");
  if (!targetId) return;

  const msg = JSON.stringify(data);
  clients.forEach((meta, client) => {
    if (meta.userId === targetId && client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

async function publish(channel, data) {
  if (typeof redis?.publish === "function") {
    await redis.publish("ws_broadcast", { channel, data });
  } else {
    broadcast(channel, data);
  }
}

function heartbeat() {
  if (heartbeatTimer) return;
  const intervalMs = Number(config?.ws?.heartbeat) || 30000;

  heartbeatTimer = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((client) => {
      if (!client.isAlive) {
        cleanup(client);
        try {
          client.terminate();
        } catch (_) {}
        return;
      }
      client.isAlive = false;
      try {
        client.ping();
      } catch (_) {}
    });
  }, intervalMs);

  if (typeof heartbeatTimer.unref === "function") {
    heartbeatTimer.unref();
  }
}

function cleanup(ws) {
  const meta = clients.get(ws);
  if (meta) {
    meta.channels.forEach((ch) => {
      const set = channels.get(ch);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          channels.delete(ch);
        }
      }
    });
  }
  clients.delete(ws);
}

function getStats() {
  return {
    clients: clients.size,
    channels: channels.size
  };
}

if (typeof redis?.subscribe === "function") {
  redis.subscribe("ws_broadcast", (msg) => {
    if (msg && msg.channel) {
      broadcast(msg.channel, msg.data);
    }
  });
}

module.exports = {
  startWS,
  broadcast,
  publish,
  sendToUser,
  subscribe,
  unsubscribe,
  getStats
};
