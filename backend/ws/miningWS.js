// backend/ws/miningWS.js
"use strict";

const WebSocket = require("ws");
const wsHub = require("./wsHub");
const redis = require("../core/redis");

let totalHashrate = 0;
const miners = new Map();
const recentRewards = [];
const MAX_HISTORY = 50;

function recalculateTotal() {
  let sum = 0;
  for (const val of miners.values()) {
    sum += Number(val) || 0;
  }
  totalHashrate = Number(sum.toFixed(8));
}

function pushReward(data) {
  recentRewards.unshift(data);
  if (recentRewards.length > MAX_HISTORY) {
    recentRewards.length = MAX_HISTORY;
  }
}

function broadcastNetwork() {
  wsHub.broadcast("mining", {
    type: "network",
    totalHashrate,
    miners: miners.size,
    time: Date.now()
  });
}

async function updateHashrate(userId, rate) {
  const id = String(userId ?? "");
  const numericRate = Number(rate);
  if (!id || !Number.isFinite(numericRate) || numericRate <= 0 || numericRate > 10000) {
    return;
  }

  miners.set(id, numericRate);
  recalculateTotal();

  try {
    await redis?.publish?.("mining_hashrate", { userId: id, rate: numericRate });
  } catch (e) {
    console.error("[MiningWS] Publish hashrate failed:", e.message);
  }

  broadcastNetwork();
}

async function removeMiner(userId) {
  const id = String(userId ?? "");
  if (!id) return;

  miners.delete(id);
  recalculateTotal();

  try {
    await redis?.publish?.("mining_remove", { userId: id });
  } catch (e) {
    console.error("[MiningWS] Publish remove failed:", e.message);
  }

  broadcastNetwork();
}

async function broadcastReward(userId, amount) {
  const data = {
    type: "reward",
    user: String(userId ?? ""),
    amount: Number(amount),
    time: Date.now()
  };

  pushReward(data);

  try {
    await redis?.publish?.("mining_reward", data);
  } catch (e) {
    console.error("[MiningWS] Publish reward failed:", e.message);
  }

  wsHub.broadcast("mining", data);
}

if (typeof redis?.subscribe === "function") {
  redis.subscribe("mining_hashrate", (msg) => {
    if (!msg?.userId) return;
    miners.set(String(msg.userId), Number(msg.rate) || 0);
    recalculateTotal();
    broadcastNetwork();
  });

  redis.subscribe("mining_remove", (msg) => {
    if (!msg?.userId) return;
    miners.delete(String(msg.userId));
    recalculateTotal();
    broadcastNetwork();
  });

  redis.subscribe("mining_reward", (msg) => {
    if (!msg) return;
    pushReward(msg);
    wsHub.broadcast("mining", msg);
  });
}

function sendSnapshot(ws) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type: "mining_snapshot",
      data: {
        totalHashrate,
        miners: miners.size,
        rewards: recentRewards
      }
    })
  );
}

function handleConnection(ws) {
  wsHub.subscribe(ws, "mining");
  sendSnapshot(ws);
}

module.exports = {
  updateHashrate,
  removeMiner,
  broadcastReward,
  handleConnection
};
