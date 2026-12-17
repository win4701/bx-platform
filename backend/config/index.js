"use strict";

/* =========================================================
   BLOXIO GLOBAL CONFIG
========================================================= */

require("dotenv").config();
const assert = require("assert");

function env(key, fallback = undefined) {
  const value = process.env[key];
  if (value === undefined || value === "") {
    if (fallback !== undefined) {
      return fallback;
    }
    throw new Error(`❌ Missing ENV: ${key}`);
  }
  return value;
}

function num(key, fallback) {
  const v = env(key, fallback);
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`❌ ENV ${key} must be a valid number`);
  }
  return n;
}

function bool(key, fallback = false) {
  const v = env(key, fallback);
  return v === "true" || v === true;
}

function optional(key, fallback = null) {
  const value = process.env[key];
  if (value === undefined || value === "") {
    return fallback;
  }
  return value;
}

const config = {
  app: {
    name: "BLOXIO",
    env: env("NODE_ENV", "development"),
    port: num("PORT", 3000),
    url: env("APP_URL", "http://localhost:3000"),
    corsOrigins: optional("CORS_ORIGINS", "")
  },

  security: {
    jwtSecret: env("JWT_SECRET"),
    jwtExpire: env("JWT_EXPIRE", "7d"),
    bcryptRounds: num("BCRYPT_ROUNDS", 12),
    rateLimit: {
      windowMs: num("RATE_LIMIT_WINDOW", 60000),
      max: num("RATE_LIMIT_MAX", 100)
    }
  },

  db: {
    url: env("DATABASE_URL"),
    ssl: bool("DB_SSL", true)
  },

  redis: {
    url: optional("REDIS_URL"),
    prefix: env("REDIS_PREFIX", "bx:")
  },

  nowpayments: {
    apiKey: optional("NOWPAY_API_KEY"),
    ipnSecret: optional("NOWPAY_IPN_SECRET"),
    baseURL: "https://api.nowpayments.io/v1"
  },

  trading: {
    fee: {
      maker: num("MAKER_FEE", 0.001),
      taker: num("TAKER_FEE", 0.002)
    },
    minOrder: num("MIN_ORDER", 1),
    maxOrder: num("MAX_ORDER", 100000)
  },

  withdraw: {
    min: num("WITHDRAW_MIN", 10),
    max: num("WITHDRAW_MAX", 50000),
    dailyLimit: num("WITHDRAW_DAILY_LIMIT", 100000)
  },

  fraud: {
    maxWithdrawPerHour: num("FRAUD_WITHDRAW_HOUR", 5),
    maxIPsPerUser: num("FRAUD_MAX_IP", 5),
    blockScore: num("FRAUD_BLOCK_SCORE", 100)
  },

  ws: {
    heartbeat: num("WS_HEARTBEAT", 30000)
  },

  features: {
    trading: bool("FEATURE_TRADING", true),
    casino: bool("FEATURE_CASINO", true),
    mining: bool("FEATURE_MINING", true),
    airdrop: bool("FEATURE_AIRDROP", true)
  }
};

(function validate() {
  assert(
    config.security.jwtSecret.length >= 16,
    "JWT_SECRET must be at least 16 characters"
  );

  if (config.app.env === "production") {
    if (!config.db.ssl) {
      console.warn("⚠️ DB SSL disabled in production");
    }
    const lower = config.security.jwtSecret.toLowerCase();
    if (lower === "change_me" || lower.includes("secret") || lower.includes("default")) {
      throw new Error("❌ Weak JWT_SECRET in production");
    }
  }
})();

module.exports = config;
