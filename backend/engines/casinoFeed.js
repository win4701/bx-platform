// backend/engines/casinoFeed.js
"use strict";

const crypto = require("crypto");
const redis = require("../core/redis");
const ws = require("../ws/wsHub");

const MAX_HISTORY = 200;
const FEED_TTL = 86400;

function eventId() {
  return crypto.randomBytes(12).toString("hex");
}

async function pushEvent(channel, data) {
  const event = {
    id: eventId(),
    ...data,
    createdAt: Date.now()
  };

  try {
    const key = `feed:${channel}`;
    if (typeof redis.lPush === "function") {
      await redis.lPush(key, JSON.stringify(event));
    }
    if (typeof redis.lTrim === "function") {
      await redis.lTrim(key, 0, MAX_HISTORY - 1);
    }
    if (typeof redis.expire === "function") {
      await redis.expire(key, FEED_TTL);
    }
  } catch (e) {
    console.error("[CasinoFeed] Redis push failed:", e.message);
  }

  try {
    await ws?.publish?.(`feed:${channel}`, event);
  } catch (e) {
    console.error("[CasinoFeed] WS publish failed:", e.message);
  }

  return event;
}

async function broadcastBet({ user, game, bet, currency = "BX" }) {
  return pushEvent("bets", {
    type: "bet",
    user,
    game,
    bet: Number(bet),
    currency
  });
}

async function broadcastWin({ user, game, payout, multiplier = null, currency = "BX" }) {
  const numericPayout = Number(payout);
  const event = await pushEvent("wins", {
    type: "win",
    user,
    game,
    payout: numericPayout,
    multiplier,
    currency
  });

  if (numericPayout >= 100) {
    await pushEvent("bigwins", {
      type: "big_win",
      user,
      game,
      payout: numericPayout,
      multiplier,
      currency
    });
  }

  return event;
}

async function broadcastWhale({ user, game, wager }) {
  return pushEvent("whales", {
    type: "whale",
    user,
    game,
    wager: Number(wager)
  });
}

async function broadcastJackpot({ user, game, payout }) {
  return pushEvent("jackpots", {
    type: "jackpot",
    user,
    game,
    payout: Number(payout)
  });
}

async function leaderboardUpdate(data) {
  return pushEvent("leaderboard", {
    type: "leaderboard",
    data
  });
}

async function getHistory(channel = "bets", limit = 50) {
  if (typeof redis.lRange !== "function") return [];
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), MAX_HISTORY);
  const data = (await redis.lRange(`feed:${channel}`, 0, safeLimit - 1)) || [];
  return data.map((x) => {
    try {
      return JSON.parse(x);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

async function cleanup() {
  // Managed by Redis key expiration
}

module.exports = {
  broadcastBet,
  broadcastWin,
  broadcastWhale,
  broadcastJackpot,
  leaderboardUpdate,
  getHistory,
  cleanup
};
