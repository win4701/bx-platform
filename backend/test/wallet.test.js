"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe("Idempotency Middleware for Wallet Operations", () => {
  it("requires X-Idempotency-Key when required is true", async () => {
    const redisPath = path.resolve(__dirname, "../core/redis.js");
    require.cache[redisPath] = {
      id: redisPath,
      filename: redisPath,
      loaded: true,
      exports: {
        async getCache() {
          return null;
        },
        async setCache() {
          return true;
        }
      }
    };

    delete require.cache[path.resolve(__dirname, "../Middleware/idempotency.js")];
    const idempotency = require("../Middleware/idempotency");
    const mw = idempotency({ required: true });

    const req = {
      headers: {},
      method: "POST",
      originalUrl: "/api/wallet/withdraw",
      body: { amount: 50 },
      query: {},
      user: { id: 10 }
    };
    const res = createRes();
    let nextCalled = false;

    await mw(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body?.error, "IDEMPOTENCY_KEY_REQUIRED");
  });

  it("replays cached response for identical key and payload", async () => {
    const store = new Map();
    const redisPath = path.resolve(__dirname, "../core/redis.js");
    require.cache[redisPath] = {
      id: redisPath,
      filename: redisPath,
      loaded: true,
      exports: {
        async getCache(k) {
          return store.get(k) || null;
        },
        async setCache(k, v) {
          store.set(k, v);
          return true;
        }
      }
    };

    delete require.cache[path.resolve(__dirname, "../Middleware/idempotency.js")];
    const idempotency = require("../Middleware/idempotency");
    const mw = idempotency({ required: true });

    const req1 = {
      headers: { "x-idempotency-key": "tx-key-001" },
      method: "POST",
      originalUrl: "/api/wallet/transfer",
      body: { to: 2, amount: 25 },
      query: {},
      user: { id: 1 }
    };
    const res1 = createRes();

    await mw(req1, res1, () => {
      res1.status(201).json({ ok: true, txId: "abc-123" });
    });

    await new Promise((r) => setImmediate(r));

    const req2 = {
      headers: { "x-idempotency-key": "tx-key-001" },
      method: "POST",
      originalUrl: "/api/wallet/transfer",
      body: { to: 2, amount: 25 },
      query: {},
      user: { id: 1 }
    };
    const res2 = createRes();
    let secondNextCalled = false;

    await mw(req2, res2, () => {
      secondNextCalled = true;
    });

    assert.equal(secondNextCalled, false);
    assert.equal(res2.statusCode, 201);
    assert.deepEqual(res2.body, { ok: true, txId: "abc-123" });
  });
});
