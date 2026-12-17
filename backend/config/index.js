// backend/config/index.js
"use strict";

require("dotenv").config();
const assert = require("assert");

function env(key, fallback = undefined) {
  const value = process.env[key];
  if (value === undefined || value === "") {
    if (fallback !== undefined) return fallback;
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
  if (value === undefined || value === "") return fallback;
  return value;
}

const config = {
  app: {
    name: "BLOXIO",
    env: env("NODE_ENV", "development"),
    port: num("PORT", 3000),
    url: env("APP_URL", "http://localhost:3000")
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
  assert(config.security.jwtSecret.length >= 16, "JWT_SECRET must be at least 16 characters");

  if (config.app.env === "production") {
    if (!config.db.ssl) {
      console.warn("⚠️ DB SSL disabled in production");
    }
    if (config.security.jwtSecret === "change_me" || config.security.jwtSecret.includes("secret")) {
      throw new Error("❌ Weak JWT_SECRET in production");
    }
  }
})();

module.exports = config;
```[span_9](start_span)[span_9](end_span)

```javascript
// backend/blockchain/mempoolWatcher.js
"use strict";

const redis = require("../core/redis");
const wsHub = require("../ws/wsHub");

async function watch(tx) {
  if (!tx || !tx.hash) return;

  try {
    if (typeof redis?.setCache === "function") {
      await redis.setCache(`pending:${tx.hash}`, tx, 60);
    }
  } catch (e) {
    console.error("[MempoolWatcher] Cache error:", e.message);
  }

  try {
    if (typeof wsHub?.publish === "function") {
      await wsHub.publish("wallet", {
        type: "pending_tx",
        tx
      });
    } else if (typeof wsHub?.broadcast === "function") {
      wsHub.broadcast("wallet", {
        type: "pending_tx",
        tx
      });
    }
  } catch (e) {
    console.error("[MempoolWatcher] WS publish error:", e.message);
  }
}

module.exports = { watch };
```[span_10](start_span)[span_10](end_span)[span_11](start_span)[span_11](end_span)

---

### 2. النسخة المحسّنة لـ `backend/blockchain/tonIndexer.js` و`backend/blockchain/txProcessor.js`

```javascript
// backend/blockchain/tonIndexer.js
"use strict";

const axios = require("axios");
const redis = require("../core/redis");
const { addJob } = require("../queues/systemQueue");

const TON_API = "https://toncenter.com/api/v2";
const API_KEY = process.env.TON_API_KEY;
const BX_CONTRACT = "EQCRYlkaR6GlssLRrQlBH3HOPJSMk_vzfAAyyuhnriX-7a_a";
const LAST_LT_KEY = "ton:indexer:last_lt";

let lastLt = "0";
let running = false;

function nanoToDecimalString(nanoValue) {
  const s = String(nanoValue ?? "").trim();
  if (!/^\d+$/.test(s)) return null;
  const bi = BigInt(s);
  if (bi <= 0n) return null;

  const scale = 1_000_000_000n;
  const whole = bi / scale;
  const frac = String(bi % scale).padStart(9, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

async function loadLastLt() {
  try {
    const cached = await redis?.getCache?.(LAST_LT_KEY);
    if (cached && /^\d+$/.test(String(cached))) {
      lastLt = String(cached);
    }
  } catch (_) {}
}

async function saveLastLt(lt) {
  lastLt = String(lt);
  try {
    await redis?.setCache?.(LAST_LT_KEY, lastLt, 86400 * 7);
  } catch (_) {}
}

async function fetchTransactions() {
  try {
    const params = {
      address: BX_CONTRACT,
      limit: 50,
      archival: true
    };
    if (lastLt && lastLt !== "0") {
      params.lt = lastLt;
    }
    if (API_KEY) {
      params.api_key = API_KEY;
    }

    const res = await axios.get(`${TON_API}/getTransactions`, {
      params,
      timeout: 15000
    });

    return Array.isArray(res.data?.result) ? res.data.result : [];
  } catch (e) {
    console.error("[TON Indexer] Fetch error:", e.message);
    return [];
  }
}

function parseTx(tx) {
  const inMsg = tx?.in_msg;
  const hash = tx?.transaction_id?.hash;
  const lt = tx?.transaction_id?.lt;
  if (!inMsg || !hash) return null;

  const amount = nanoToDecimalString(inMsg.value);
  if (!amount) return null;

  return {
    hash: String(hash),
    from: inMsg.source ? String(inMsg.source) : null,
    to: inMsg.destination ? String(inMsg.destination) : null,
    amount,
    lt: lt ? String(lt) : null
  };
}

async function processTx(tx) {
  const parsed = parseTx(tx);
  if (!parsed) return;

  const dedupeKey = `tx:processed:${parsed.hash}`;
  const exists = await redis?.getCache?.(dedupeKey);
  if (exists) return;

  await addJob("onchain_tx", parsed);
  await redis?.setCache?.(dedupeKey, "1", 86400);
}

async function run() {
  if (running) return;
  running = true;

  try {
    await loadLastLt();
    const txs = await fetchTransactions();

    for (const tx of txs) {
      await processTx(tx);
      if (tx?.transaction_id?.lt && /^\d+$/.test(String(tx.transaction_id.lt))) {
        if (BigInt(tx.transaction_id.lt) > BigInt(lastLt || "0")) {
          await saveLastLt(tx.transaction_id.lt);
        }
      }
    }
  } finally {
    running = false;
  }
}

module.exports = {
  run
};
```[span_12](start_span)[span_12](end_span)

```javascript
// backend/blockchain/txProcessor.js
"use strict";

const ledger = require("../core/ledger");

async function mapAddress(db, address) {
  if (!address) return null;

  const r = await db.query(
    `SELECT user_id
     FROM wallets
     WHERE deposit_address = $1
     LIMIT 1`,
    [String(address).trim()]
  );

  return r.rows[0]?.user_id || null;
}

async function process(db, data) {
  if (!data || typeof data !== "object") return;

  const { hash, to, amount } = data;
  if (!hash || !to || !amount) return;

  const userTo = await mapAddress(db, to);
  if (!userTo) return;

  await db.transaction(async (tx) => {
    const existing = await tx.query(
      `SELECT id
       FROM wallet_transactions
       WHERE reference_type = 'ton_tx'
         AND reference_id = $1
       LIMIT 1`,
      [String(hash)]
    );

    if (existing.rows.length > 0) {
      return;
    }

    await ledger.credit({
      userId: userTo,
      asset: "BX",
      amount: String(amount),
      reason: "onchain_deposit",
      tx
    });

    await tx.query(
      `UPDATE wallet_transactions
       SET reference_type = 'ton_tx',
           reference_id = $1,
           meta = COALESCE(meta, '{}'::jsonb) || $2::jsonb
       WHERE ctid IN (
         SELECT ctid
         FROM wallet_transactions
         WHERE user_id = $3
           AND asset = 'BX'
           AND type = 'credit'
           AND reason = 'onchain_deposit'
           AND reference_id IS NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
       )`,
      [String(hash), JSON.stringify({ txHash: String(hash), from: data.from || null, to: String(to) }), userTo]
    );
  });
}

module.exports = {
  process
};
