"use strict";

/* =========================================================
   BLOXIO AFFILIATE ENGINE — TRANSACTION HARDENED
========================================================= */

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const FraudEngine = require("../core/fraudEngine");
const ws = require("../ws/wsHub");

const fraud = new FraudEngine(db);

const MAX_LEVEL = 5;
const MIN_AMOUNT = 0.01;
const DAILY_CAP = 5000;
const TX_CAP = 100;
const VIP_CACHE_TTL_MS = 60_000;

const vipCache = new Map();

function getLevelPercent(level) {
  switch (level) {
    case 1: return 0.05;
    case 2: return 0.03;
    case 3: return 0.02;
    case 4: return 0.01;
    case 5: return 0.005;
    default: return 0;
  }
}

async function getParent(client, userId) {
  const r = await client.query(
    `SELECT referred_by FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  return r.rows[0]?.referred_by || null;
}

async function getVIPBoost(client, userId) {
  const key = String(userId);
  const cached = vipCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.boost;
  }

  const r = await client.query(
    `SELECT vip_level, total_volume FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );

  const volume = Number(r.rows[0]?.total_volume || 0);
  let boost = 1;
  if (volume >= 1_000_000) boost = 2;
  else if (volume >= 100_000) boost = 1.5;
  else if (volume >= 10_000) boost = 1.2;

  vipCache.set(key, {
    boost,
    expiresAt: Date.now() + VIP_CACHE_TTL_MS
  });

  return boost;
}

async function getTodayRewards(client, userId) {
  const r = await client.query(
    `SELECT COALESCE(SUM(amount), 0)::text AS total
     FROM affiliate_commissions
     WHERE to_user = $1
       AND created_at >= NOW() - INTERVAL '1 day'`,
    [userId]
  );
  return Number(r.rows[0]?.total || 0);
}

async function updateStats(client, userId, reward) {
  await client.query(
    `UPDATE users
     SET affiliate_earnings = COALESCE(affiliate_earnings, 0) + $1::numeric
     WHERE id = $2`,
    [reward, userId]
  );
}

async function realtime(userId, payload) {
  try {
    await ws?.sendToUser?.(String(userId), payload);
  } catch (e) {
    console.error("[Affiliate] WS notify failed:", e.message);
  }
}

async function processAffiliate(userId, amount, type) {
  const numericAmount = Number(amount);
  if (!userId || !Number.isFinite(numericAmount) || numericAmount < MIN_AMOUNT) {
    return;
  }

  const lockKey = `aff_lock:${userId}`;
  const locked = typeof redis?.lock === "function"
    ? await redis.lock(lockKey, 5)
    : true;

  if (!locked) {
    return;
  }

  try {
    await db.transaction(async (tx) => {
      let current = String(userId);
      let level = 1;
      const visited = new Set([current]);

      while (level <= MAX_LEVEL) {
        const parentRaw = await getParent(tx, current);
        if (!parentRaw) break;

        const parent = String(parentRaw);

        if (visited.has(parent)) {
          console.warn("[Affiliate] Loop blocked", { userId, parent, level });
          break;
        }
        visited.add(parent);

        if (parent === String(userId)) {
          break;
        }

        const risk = typeof fraud.scoreUser === "function"
          ? await fraud.scoreUser(parent)
          : 0;

        if (Number(risk) > 80) {
          current = parent;
          level += 1;
          continue;
        }

        const percent = getLevelPercent(level);
        if (percent <= 0) {
          current = parent;
          level += 1;
          continue;
        }

        const boost = await getVIPBoost(tx, parent);
        let reward = numericAmount * percent * boost;

        if (!Number.isFinite(reward) || reward < 0.00001) {
          current = parent;
          level += 1;
          continue;
        }

        reward = Math.min(reward, TX_CAP);

        const today = await getTodayRewards(tx, parent);
        if (today >= DAILY_CAP) {
          current = parent;
          level += 1;
          continue;
        }

        const remainingCap = Math.max(0, DAILY_CAP - today);
        reward = Math.min(reward, remainingCap);
        if (reward < 0.00001) {
          current = parent;
          level += 1;
          continue;
        }

        const rewardText = reward.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");

        await ledger.credit({
          userId: parent,
          asset: "BX",
          amount: rewardText,
          reason: "affiliate_reward",
          tx
        });

        await tx.query(
          `INSERT INTO affiliate_commissions
             (from_user, to_user, level, amount, type, created_at)
           VALUES ($1, $2, $3, $4::numeric, $5, NOW())`,
          [String(userId), parent, level, rewardText, type || "trade"]
        );

        await updateStats(tx, parent, rewardText);

        await realtime(parent, {
          type: "affiliate_reward",
          amount: rewardText,
          level
        });

        current = parent;
        level += 1;
      }
    });
  } catch (e) {
    console.error("[Affiliate] Process error:", e.message);
  } finally {
    if (typeof redis?.unlock === "function") {
      try {
        await redis.unlock(lockKey);
      } catch (_) {}
    }
  }
}

module.exports = {
  processAffiliate
};
