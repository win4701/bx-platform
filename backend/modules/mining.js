// backend/modules/mining.js
"use strict";

const express = require("express");
const router = express.Router();

const auth = require("../middleware/auth");
const engine = require("../engines/miningEngine");
const riskEngine = require("../core/riskEngine");
const redis = require("../core/redis");
const ws = require("../ws/wsHub");

const MAX_HASHRATE = 1000;
const COOLDOWN_SECONDS = 5;

async function checkCooldown(userId) {
  if (!redis?.incr) return true;
  try {
    const key = `mining:cd:${userId}`;
    const count = Number(await redis.incr(key));
    if (count === 1 && typeof redis.expire === "function") {
      await redis.expire(key, COOLDOWN_SECONDS);
    }
    return count === 1;
  } catch {
    return true;
  }
}

router.post("/start", auth, async (req, res) => {
  try {
    const userId = req.user.id;

    if (!(await checkCooldown(userId))) {
      return res.status(429).json({
        success: false,
        error: "too_many_requests"
      });
    }

    const hashRate = Number(req.body?.hashRate);
    if (!Number.isFinite(hashRate) || hashRate <= 0) {
      return res.status(400).json({
        success: false,
        error: "invalid_hashrate"
      });
    }

    if (hashRate > MAX_HASHRATE) {
      return res.status(400).json({
        success: false,
        error: "hashrate_too_high"
      });
    }

    await riskEngine.checkMining(hashRate);
    const result = await engine.startMining(userId, hashRate);

    try {
      await ws?.sendToUser?.(String(userId), {
        type: "mining_started",
        hashRate
      });
    } catch (_) {}

    return res.json({
      success: true,
      ...result
    });
  } catch (e) {
    const clientErrors = new Set([
      "invalid_hashrate",
      "hashrate_out_of_range",
      "hashrate_too_high",
      "already_mining",
      "MINING_LIMIT"
    ]);
    const isClient = clientErrors.has(e.code) || clientErrors.has(e.message);
    return res.status(isClient ? 400 : 500).json({
      success: false,
      error: e.message || "mining_start_failed"
    });
  }
});

router.post("/stop", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await engine.stopMining(userId);

    try {
      await ws?.sendToUser?.(String(userId), {
        type: "mining_stopped"
      });
    } catch (_) {}

    return res.json(result);
  } catch (e) {
    console.error("[Mining Stop]", e.message);
    return res.status(500).json({
      success: false,
      error: "mining_stop_failed"
    });
  }
});

router.get("/status", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const status = await engine.getMiningStatus(userId);

    return res.json({
      success: true,
      active: Boolean(status && status.status === "active"),
      session: status
    });
  } catch (e) {
    console.error("[Mining Status]", e.message);
    return res.status(500).json({
      success: false,
      error: "mining_status_failed"
    });
  }
});

module.exports = router;
