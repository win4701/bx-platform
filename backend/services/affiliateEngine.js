"use strict";

/* =========================================================
   BXS AFFILIATE ENGINE — ENTERPRISE SYSTEM (HARDENED)
========================================================= */

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const fraud = require("../core/fraudEngine");

const MAX_LEVEL = 5;
const MIN_AMOUNT = 0.01;
const DAILY_CAP = 5000;
const TX_CAP = 100;
const VIP_CACHE_TTL_MS = 60000;
const MAX_VIP_CACHE_SIZE = 5000;

const vipCache = new Map();

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getLevelPercent(level) {
  switch (level) {
    case 1:
      return 0.05;
    case 2:
      return 0.03;
    case 3:
      return 0.02;
    case 4:
      return 0.01;
    case 5:
      return 0.005;
    default:
      return 0;
  }
}

async function getParent(client, userId) {
  const res = await client.query(
    `SELECT referred_by
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );

  return res.rows[0]?.referred_by || null;
}

async function getVIPBoost(client, userId) {
  const cached = vipCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.boost;
  }

  let boost = 1;

  try {
    const res = await client.query(
      `SELECT COALESCE(SUM(amount), 0) AS volume
       FROM trades
       WHERE maker_id = $1 OR taker_id = $1`,
      [userId]
    );
    const volume = toFiniteNumber(res.rows[0]?.volume, 0);

    if (volume >= 1000000) {
      boost = 2;
    } else if (volume >= 100000) {
      boost = 1.5;
    } else if (volume >= 10000) {
      boost = 1.2;
    }
  } catch (_) {
    boost = 1;
  }

  if (vipCache.size >= MAX_VIP_CACHE_SIZE) {
    const oldestKey = vipCache.keys().next().value;
    if (oldestKey !== undefined) {
      vipCache.delete(oldestKey);
    }
  }

  vipCache.set(userId, {
    boost,
    expiresAt: Date.now() + VIP_CACHE_TTL_MS
  });

  return boost;
}

async function getTodayRewards(client, userId) {
  const res = await client.query(
    `SELECT COALESCE(SUM(amount), 0) AS total
     FROM wallet_transactions
     WHERE user_id = $1
       AND asset = 'BX'
       AND type = 'credit'
       AND reason = 'affiliate_reward'
       AND created_at >= NOW() - INTERVAL '24 hours'`,
    [userId]
  );

  return toFiniteNumber(res.rows[0]?.total, 0);
}

function realtime(userId, payload) {
  try {
    const ws = global.WS_HUB || global.WS;
    if (!ws) return;

    if (typeof ws.sendToUser === "function") {
      ws.sendToUser(userId, payload);
    } else if (typeof ws.publish === "function") {
      ws.publish(`user:${userId}`, payload);
    }
  } catch (_) {}
}

async function processAffiliate(userId, amount, type) {
  const numericAmount = toFiniteNumber(amount, 0);
  if (!userId || numericAmount < MIN_AMOUNT) {
    return;
  }

  const lockKey = `aff_lock:${userId}`;
  const locked = await redis?.lock?.(lockKey, 5);
  if (!locked) {
    return;
  }

  try {
    await db.transaction(async (client) => {
      let current = userId;
      let level = 1;
      const visited = new Set([userId]);

      while (level <= MAX_LEVEL) {
        const parent = await getParent(client, current);
        if (!parent) break;

        if (visited.has(parent) || parent === userId) {
          break;
        }
        visited.add(parent);

        const risk = await fraud?.scoreUser?.(parent);
        if (toFiniteNumber(risk, 0) > 80) {
          current = parent;
          level++;
          continue;
        }

        const percent = getLevelPercent(level);
        if (percent <= 0) {
          current = parent;
          level++;
          continue;
        }

        const boost = await getVIPBoost(client, parent);
        let reward = numericAmount * percent * boost;

        if (!Number.isFinite(reward) || reward < 0.00001) {
          current = parent;
          level++;
          continue;
        }

        reward = Math.min(reward, TX_CAP);

        const today = await getTodayRewards(client, parent);
        if (today >= DAILY_CAP) {
          current = parent;
          level++;
          continue;
        }

        const remainingCap = Math.max(0, DAILY_CAP - today);
        reward = Math.min(reward, remainingCap);
        if (reward < 0.00001) {
          current = parent;
          level++;
          continue;
        }

        const formattedReward = Number(reward.toFixed(8));
        if (formattedReward <= 0) {
          current = parent;
          level++;
          continue;
        }

        await ledger.credit({
          userId: parent,
          asset: "BX",
          amount: formattedReward,
          reason: "affiliate_reward",
          tx: client
        });

        await client.query(
          `UPDATE wallet_transactions
           SET reference_type = 'affiliate',
               reference_id = $1,
               meta = COALESCE(meta, '{}'::jsonb) || $2::jsonb
           WHERE ctid IN (
             SELECT ctid
             FROM wallet_transactions
             WHERE user_id = $3
               AND asset = 'BX'
               AND type = 'credit'
               AND reason = 'affiliate_reward'
               AND reference_id IS NULL
             ORDER BY created_at DESC, id DESC
             LIMIT 1
           )`,
          [
            `${userId}:${level}:${type || "activity"}`,
            JSON.stringify({
              fromUser: userId,
              level,
              source: type || "activity"
            }),
            parent
          ]
        );

        realtime(parent, {
          type: "affiliate_reward",
          amount: formattedReward,
          level
        });

        current = parent;
        level++;
      }
    });
  } catch (err) {
    console.error("[AffiliateEngine] Error:", err.message);
  } finally {
    try {
      await redis?.unlock?.(lockKey);
    } catch (_) {}
  }
}

module.exports = {
  processAffiliate
};
