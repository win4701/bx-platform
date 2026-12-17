"use strict";

/* =========================================================
   BLOXIO WITHDRAW FRAUD ENGINE — HARDENED PROTECTION
========================================================= */

const config = require("../config");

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

class WithdrawFraud {
  constructor(db) {
    this.db = db;
  }

  async check({ userId, amount, ip }) {
    const numericAmount = Number(amount);
    if (!userId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error("invalid_data");
    }

    const maxWithdraw = Number(config?.withdraw?.max ?? Infinity);
    if (numericAmount > maxWithdraw) {
      return this.block("max_limit");
    }

    const risk = await this.getRiskScore(userId);
    if (risk > 10 && numericAmount > 1000) {
      return this.block("high_risk_user");
    }

    const velocity = await this.checkVelocity(userId);
    if (velocity) {
      return velocity;
    }

    const daily = await this.checkDaily(userId, numericAmount);
    if (daily) {
      return daily;
    }

    const ipCheck = await this.checkIP(userId, ip);
    if (ipCheck) {
      return ipCheck;
    }

    const black = await this.checkBlacklist(userId);
    if (black) {
      return black;
    }

    return { blocked: false };
  }

  block(reason) {
    return {
      blocked: true,
      reason
    };
  }

  async getRiskScore(userId) {
    const key = `risk:${userId}`;
    const cached = cacheGet(key);
    if (cached !== null) return cached;

    const r = await this.db.query(
      `
      SELECT COUNT(*) AS c
      FROM fraud_logs
      WHERE user_id = $1
      `,
      [userId]
    );

    const score = Number(r.rows[0]?.c || 0);
    cacheSet(key, score, 10000);
    return score;
  }

  async checkVelocity(userId) {
    const r = await this.db.query(
      `
      SELECT COUNT(*) AS c
      FROM withdrawals
      WHERE user_id = $1
        AND created_at > NOW() - INTERVAL '1 minute'
      `,
      [userId]
    );

    if (Number(r.rows[0]?.c || 0) > 3) {
      return this.block("velocity_attack");
    }
    return null;
  }

  async checkDaily(userId, amount) {
    const dailyLimit = Number(config?.withdraw?.dailyLimit ?? Infinity);
    if (!Number.isFinite(dailyLimit)) {
      return null;
    }

    const r = await this.db.query(
      `
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM withdrawals
      WHERE user_id = $1
        AND created_at > NOW() - INTERVAL '1 day'
      `,
      [userId]
    );

    const total = Number(r.rows[0]?.total || 0);
    if (total + amount > dailyLimit) {
      return this.block("daily_limit");
    }
    return null;
  }

  async checkIP(userId, ip) {
    if (!ip) return null;

    const r = await this.db.query(
      `
      SELECT COUNT(*) AS c
      FROM audit_logs
      WHERE user_id = $1
        AND ip_address = $2
      `,
      [userId, String(ip)]
    );

    if (Number(r.rows[0]?.c || 0) === 0) {
      return this.block("new_ip");
    }
    return null;
  }

  async checkBlacklist(userId) {
    const r = await this.db.query(
      `
      SELECT banned, frozen
      FROM users
      WHERE id = $1
      LIMIT 1
      `,
      [userId]
    );

    const row = r.rows[0];
    if (row?.banned || row?.frozen) {
      return this.block("blacklisted");
    }
    return null;
  }
}

module.exports = WithdrawFraud;
