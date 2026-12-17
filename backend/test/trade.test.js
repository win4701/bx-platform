"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

describe("TradesFeed Engine Validation & Ticker", () => {
  it("rejects invalid trade payloads and computes ticker stats", async () => {
    const lists = new Map();
    const redisPath = path.resolve(__dirname, "../core/redis.js");
    const wsPath = path.resolve(__dirname, "../ws/wsHub.js");
    const candlePath = path.resolve(__dirname, "../engines/candleEngine.js");

    require.cache[redisPath] = {
      id: redisPath,
      filename: redisPath,
      loaded: true,
      exports: {
        async lPush(key, val) {
          const arr = lists.get(key) || [];
          arr.unshift(val);
          lists.set(key, arr);
        },
        async lTrim(key, start, end) {
          const arr = lists.get(key) || [];
          lists.set(key, arr.slice(start, end + 1));
        },
        async expire() {
          return true;
        },
        async publish() {
          return 1;
        },
        async lRange(key, start, end) {
          const arr = lists.get(key) || [];
          return arr.slice(start, end + 1);
        }
      }
    };

    require.cache[wsPath] = {
      id: wsPath,
      filename: wsPath,
      loaded: true,
      exports: {
        async publish() {}
      }
    };

    require.cache[candlePath] = {
      id: candlePath,
      filename: candlePath,
      loaded: true,
      exports: {
        async updateCandle() {}
      }
    };

    delete require.cache[path.resolve(__dirname, "../engines/tradesFeed.js")];
    const tradesFeed = require("../engines/tradesFeed");

    await assert.rejects(
      () => tradesFeed.publishTrade({ pair: "BX_USDT", price: -5, amount: 10 }),
      /invalid_trade_payload/
    );

    await tradesFeed.publishTrade({ pair: "BX_USDT", price: 10, amount: 2, side: "buy" });
    await tradesFeed.publishTrade({ pair: "BX_USDT", price: 12, amount: 3, side: "sell" });

    const stats = await tradesFeed.ticker("BX_USDT");
    assert.equal(stats.pair, "BX_USDT");
    assert.equal(stats.last, 12);
    assert.equal(stats.high, 12);
    assert.equal(stats.low, 10);
    assert.equal(stats.volume, 5);
    assert.equal(stats.trades, 2);
  });
});
