"use strict";

/* =========================================================
   BLOXIO RISK ENGINE — HARDENED PROTECTION SYSTEM
========================================================= */

const db = require("../database");
const config = require("../config");

function limits() {
  return {
    maxBet: Number(config?.trading?.maxBet ?? 500),
    maxWin: Number(config?.trading?.maxWin ?? 5000),
    maxDailyBet: Number(config?.trading?.maxDailyBet ?? 10000),
    maxExposure: Number(config?.trading?.maxExposure ?? 200000),
    maxOrder: Number(config?.trading?.maxOrder ?? 50000),
    maxMiningHashRate: Number(config?.mining?.maxHashRate ?? 1000)
  };
}

async function getUserRisk(userId) {
  const r = await db.query(
    `
    SELECT COUNT(*) AS total
    FROM fraud_logs
    WHERE user_id = $1
    `,
    [userId]
  );

  return Number(r.rows[0]?.total || 0);
}

const cache = new Map();

function cacheGet(key) {
  const v = cache.get(key);
  if (!v) return null;
  if (Date.now() > v.exp) {
    cache.delete(key);
    return null;
  }
  return v.value;
}

function cacheSet(key, value, ttl = 5000) {
  cache.set(key, {
    value,
    exp: Date.now() + ttl
  });
}

async function checkBet(userId, bet) {
  const numericBet = Number(bet);
  if (!Number.isFinite(numericBet) || numericBet <= 0) {
    throw new Error("invalid_bet");
  }

  const l = limits();
  const risk = await getUserRisk(userId);
  const dynamicMax = risk > 5 ? l.maxBet / 2 : l.maxBet;

  if (numericBet > dynamicMax) {
    throw new Error("BET_LIMIT_EXCEEDED");
  }

  const cacheKey = `bet:${userId}`;
  let total = cacheGet(cacheKey);

  if (total === null) {
    const r = await db.query(
      `
      SELECT COALESCE(SUM(bet), 0) AS total
      FROM casino_bets
      WHERE user_id = $1
        AND created_at > NOW() - INTERVAL '1 day'
      `,
      [userId]
    );

    total = Number(r.rows[0]?.total || 0);
    cacheSet(cacheKey, total, 5000);
  }

  if (total + numericBet > l.maxDailyBet) {
    throw new Error("DAILY_LIMIT_EXCEEDED");
  }
}

function checkWin(win) {
  const numericWin = Number(win);
  if (!Number.isFinite(numericWin) || numericWin < 0) {
    throw new Error("invalid_win");
  }

  const l = limits();
  if (numericWin > l.maxWin) {
    throw new Error("WIN_LIMIT_EXCEEDED");
  }
}

async function getExposure() {
  const cacheKey = "exposure";
  const cached = cacheGet(cacheKey);
  if (cached !== null) return cached;

  const r = await db.query(
    `
    SELECT COALESCE(SUM(payout - bet), 0) AS exposure
    FROM casino_bets
    WHERE created_at > NOW() - INTERVAL '1 hour'
    `
  );

  const exposure = Number(r.rows[0]?.exposure || 0);
  cacheSet(cacheKey, exposure, 3000);
  return exposure;
}

async function checkExposure(amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new Error("invalid_amount");
  }

  const l = limits();
  const exposure = await getExposure();
  if (exposure + numericAmount > l.maxExposure) {
    throw new Error("HOUSE_RISK_LIMIT");
  }
}

async function checkMarketOrder(userId, amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("invalid_amount");
  }

  const l = limits();
  const risk = await getUserRisk(userId);

  if (risk > 10 && numericAmount > 2000) {
    throw new Error("RISK_LIMIT");
  }

  if (numericAmount > l.maxOrder) {
    throw new Error("ORDER_TOO_LARGE");
  }
}

function checkMining(hashRate) {
  const numericHash = Number(hashRate);
  if (!Number.isFinite(numericHash) || numericHash < 0) {
    throw new Error("invalid_hash_rate");
  }

  const l = limits();
  if (numericHash > l.maxMiningHashRate) {
    throw new Error("MINING_LIMIT");
  }
}

async function detectAnomaly(userId) {
  const r = await db.query(
    `
    SELECT COUNT(*) AS c
    FROM casino_bets
    WHERE user_id = $1
      AND created_at > NOW() - INTERVAL '1 minute'
    `,
    [userId]
  );

  if (Number(r.rows[0]?.c || 0) > 20) {
    throw new Error("SPAM_ACTIVITY");
  }
}

async function fullCheck({ userId, amount, type }) {
  await detectAnomaly(userId);

  if (type === "casino") {
    await checkBet(userId, amount);
    await checkExposure(amount);
  } else if (type === "trade") {
    await checkMarketOrder(userId, amount);
  }
}

module.exports = {
  checkBet,
  checkWin,
  checkExposure,
  checkMarketOrder,
  checkMining,
  fullCheck,
  getUserRisk
};
