"use strict";

/* =========================================================
   BLOXIO FRAUD ENGINE — HARDENED RISK SYSTEM
========================================================= */

const redis = require("../core/redis");
const geoip = require("geoip-lite");

const CONFIG = Object.freeze({
  txLimit: 100000,
  txPerMinute: 10,
  ipBurst: 30,
  highRiskScore: 80,
  mediumRiskScore: 50,
  vpnPenalty: 25,
  multiAccountPenalty: 35
});

const HIGH_RISK_COUNTRIES = new Set(["KP", "IR"]);

class FraudEngine {
  constructor(db) {
    this.db = db;
  }

  async check(data = {}) {
    const {
      userId,
      amount,
      ip,
      wallet,
      deviceId
    } = data;

    let score = 0;
    const reasons = [];

    const numericAmount = Number(amount);
    if (Number.isFinite(numericAmount) && numericAmount > CONFIG.txLimit) {
      score += 40;
      reasons.push("large_transaction");
    }

    const velocity = await this.velocityCheck(userId);
    score += velocity.score;
    reasons.push(...velocity.reasons);

    const ipRisk = await this.ipCheck(ip);
    score += ipRisk.score;
    reasons.push(...ipRisk.reasons);

    const geo = this.geoCheck(ip);
    score += geo.score;
    reasons.push(...geo.reasons);

    const device = await this.deviceCheck(userId, deviceId);
    score += device.score;
    reasons.push(...device.reasons);

    const walletRisk = await this.walletCheck(wallet);
    score += walletRisk.score;
    reasons.push(...walletRisk.reasons);

    const level = this.level(score);

    if (userId && redis && typeof redis.setCache === "function") {
      try {
        await redis.setCache(`fraud:score:${userId}`, score, 3600);
      } catch (_) {}
    }

    await this.audit({ userId, score, reasons, level });

    return {
      blocked: score >= CONFIG.highRiskScore,
      review: score >= CONFIG.mediumRiskScore,
      risk: score,
      level,
      reasons
    };
  }

  async velocityCheck(userId) {
    if (!userId || !redis || typeof redis.incr !== "function") {
      return { score: 0, reasons: [] };
    }

    try {
      const key = `fraud:tx:${userId}`;
      const count = Number(await redis.incr(key));
      if (count === 1 && typeof redis.expire === "function") {
        await redis.expire(key, 60);
      }

      if (count > CONFIG.txPerMinute) {
        return { score: 30, reasons: ["velocity_limit"] };
      }
    } catch (_) {}

    return { score: 0, reasons: [] };
  }

  async ipCheck(ip) {
    if (!ip || !redis || typeof redis.incr !== "function") {
      return { score: 0, reasons: [] };
    }

    let score = 0;
    const reasons = [];

    try {
      const key = `fraud:ip:${ip}`;
      const count = Number(await redis.incr(key));
      if (count === 1 && typeof redis.expire === "function") {
        await redis.expire(key, 10);
      }

      if (count > CONFIG.ipBurst) {
        score += 25;
        reasons.push("ip_burst");
      }

      if (await this.isVPN(ip)) {
        score += CONFIG.vpnPenalty;
        reasons.push("vpn_detected");
      }
    } catch (_) {}

    return { score, reasons };
  }

  geoCheck(ip) {
    if (!ip || typeof ip !== "string") {
      return { score: 0, reasons: [] };
    }

    const cleanIp = ip.replace(/^::ffff:/, "").trim();
    if (!cleanIp || cleanIp === "127.0.0.1" || cleanIp === "::1") {
      return { score: 0, reasons: [] };
    }

    const geo = geoip.lookup(cleanIp);
    if (!geo || !geo.country) {
      return { score: 0, reasons: [] };
    }

    if (HIGH_RISK_COUNTRIES.has(String(geo.country).toUpperCase())) {
      return { score: 40, reasons: ["high_risk_country"] };
    }

    return { score: 0, reasons: [] };
  }

  async deviceCheck(userId, deviceId) {
    if (!deviceId) {
      return { score: 10, reasons: ["missing_device"] };
    }

    if (!redis || typeof redis.getCache !== "function" || typeof redis.setCache !== "function") {
      return { score: 0, reasons: [] };
    }

    try {
      const key = `device:${String(deviceId).slice(0, 255)}`;
      const existing = await redis.getCache(key);
      const users = Array.isArray(existing) ? [...existing] : [];
      const normalizedUser = String(userId || "");

      if (normalizedUser && !users.includes(normalizedUser)) {
        users.push(normalizedUser);
        await redis.setCache(key, users, 86400);
      }

      if (users.length > 3) {
        return { score: CONFIG.multiAccountPenalty, reasons: ["multi_account_device"] };
      }
    } catch (_) {}

    return { score: 0, reasons: [] };
  }

  async walletCheck(wallet) {
    if (!wallet) {
      return { score: 0, reasons: [] };
    }
    return { score: 0, reasons: [] };
  }

  level(score) {
    if (score >= 80) return "critical";
    if (score >= 50) return "high";
    if (score >= 25) return "medium";
    return "low";
  }

  async isVPN(_ip) {
    return false;
  }

  async audit(data) {
    try {
      console.log("[FRAUD]", data);
    } catch (_) {}
  }

  async scoreUser(userId) {
    if (!userId || !redis || typeof redis.getCache !== "function") {
      return 0;
    }
    try {
      return Number((await redis.getCache(`fraud:score:${userId}`)) || 0);
    } catch (_) {
      return 0;
    }
  }
}

module.exports = FraudEngine;
