// backend/modules/airdrop.js
"use strict";

const express = require("express");
const router = express.Router();

const db = require("../database");
const auth = require("../middleware/auth");
const economy = require("../core/bxEconomy");

const BASE_REWARD = 0.10;
const MAX_REWARD = 1.5;
const REFERRAL_REWARD = 0.25;
const MULTI_ACCOUNT_LIMIT = 5;

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || "0.0.0.0";
}

async function hasDeposit(userId, client = db) {
  const r = await client.query(
    `SELECT 1 FROM deposits WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  return r.rows.length > 0;
}

async function isMultiAccount(ip, client = db) {
  const r = await client.query(
    `SELECT COUNT(*)::int AS count FROM users WHERE last_ip = $1`,
    [ip]
  );
  return Number(r.rows[0]?.count || 0) > MULTI_ACCOUNT_LIMIT;
}

router.get("/ref", auth, async (req, res) => {
  const userId = req.user.id;
  const appUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
  const link = appUrl ? `${appUrl}?ref=${userId}` : `?ref=${userId}`;

  return res.json({
    success: true,
    refCode: userId,
    link
  });
});

router.get("/status", auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const [claim, refs, tasks] = await Promise.all([
      db.query(`SELECT 1 FROM airdrop_claims WHERE user_id = $1 LIMIT 1`, [userId]),
      db.query(`SELECT COUNT(*)::int AS count FROM referrals WHERE referrer_id = $1`, [userId]),
      db.query(`SELECT task_id, done FROM airdrop_tasks WHERE user_id = $1`, [userId])
    ]);

    const taskMap = new Map(tasks.rows.map((row) => [row.task_id, Boolean(row.done)]));

    const taskList = [
      { id: "visit", reward: 0.2 },
      { id: "join", reward: 0.3 },
      { id: "trade", reward: 0.5 }
    ].map((t) => ({
      id: t.id,
      reward: t.reward,
      done: taskMap.get(t.id) || false
    }));

    const reward = Number(
      taskList
        .filter((t) => t.done)
        .reduce((sum, t) => sum + t.reward, 0)
        .toFixed(4)
    );

    return res.json({
      success: true,
      claimed: claim.rows.length > 0,
      reward,
      referrals: Number(refs.rows[0]?.count || 0),
      referralReward: REFERRAL_REWARD,
      refCode: userId,
      tasks: taskList
    });
  } catch (e) {
    console.error("[Airdrop Status]", e.message);
    return res.status(500).json({ success: false, error: "status_error" });
  }
});

router.post("/task", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const taskId = String(req.body?.task_id || "").trim();
    const allowedTasks = new Set(["visit", "join", "trade"]);

    if (!allowedTasks.has(taskId)) {
      return res.status(400).json({ success: false, error: "invalid_task" });
    }

    await db.query(
      `INSERT INTO airdrop_tasks (user_id, task_id, done)
       VALUES ($1, $2, true)
       ON CONFLICT (user_id, task_id)
       DO UPDATE SET done = true`,
      [userId, taskId]
    );

    return res.json({ success: true });
  } catch (e) {
    console.error("[Airdrop Task]", e.message);
    return res.status(500).json({ success: false, error: "task_error" });
  }
});

router.post("/claim", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const ip = getClientIp(req);

    const reward = await db.transaction(async (tx) => {
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [`airdrop:claim:${userId}`]);

      const claimed = await tx.query(
        `SELECT 1 FROM airdrop_claims WHERE user_id = $1 LIMIT 1`,
        [userId]
      );
      if (claimed.rows.length) {
        throw Object.assign(new Error("already_claimed"), { statusCode: 400 });
      }

      if (await isMultiAccount(ip, tx)) {
        throw Object.assign(new Error("multi_account_detected"), { statusCode: 403 });
      }

      if (!(await hasDeposit(userId, tx))) {
        throw Object.assign(new Error("deposit_required"), { statusCode: 403 });
      }

      const tasks = await tx.query(
        `SELECT COUNT(*)::int AS count FROM airdrop_tasks WHERE user_id = $1 AND done = true`,
        [userId]
      );

      const doneCount = Number(tasks.rows[0]?.count || 0);
      const calculated = Math.min(BASE_REWARD + doneCount * 0.2, MAX_REWARD);

      if (calculated <= 0) {
        throw Object.assign(new Error("no_reward"), { statusCode: 400 });
      }

      await economy.rewardBX(userId, calculated, "airdrop", tx);

      await tx.query(
        `INSERT INTO airdrop_claims (user_id, claimed, claimed_at, ip)
         VALUES ($1, true, NOW(), $2)`,
        [userId, ip]
      );

      return calculated;
    });

    return res.json({
      success: true,
      reward
    });
  } catch (e) {
    const code = e.statusCode || 500;
    if (code >= 500) {
      console.error("[Airdrop Claim]", e.message);
    }
    return res.status(code).json({
      success: false,
      error: code >= 500 ? "claim_error" : e.message
    });
  }
});

router.post("/ref", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const refCode = String(req.body?.refCode || "").trim();

    if (!refCode || refCode === String(userId) || !/^[1-9]\d*$/.test(refCode)) {
      return res.status(400).json({ success: false, error: "invalid_ref" });
    }

    const result = await db.transaction(async (tx) => {
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [`airdrop:ref:${userId}`]);

      const exists = await tx.query(
        `SELECT 1 FROM referrals WHERE user_id = $1 LIMIT 1`,
        [userId]
      );
      if (exists.rows.length) {
        return { alreadyReferred: true };
      }

      if (!(await hasDeposit(userId, tx))) {
        throw Object.assign(new Error("deposit_required"), { statusCode: 403 });
      }

      const referrer = await tx.query(
        `SELECT id FROM users WHERE id = $1 LIMIT 1`,
        [refCode]
      );
      if (!referrer.rows.length) {
        throw Object.assign(new Error("invalid_ref"), { statusCode: 400 });
      }

      await tx.query(
        `INSERT INTO referrals (user_id, referrer_id, created_at)
         VALUES ($1, $2, NOW())`,
        [userId, refCode]
      );

      await economy.rewardBX(refCode, REFERRAL_REWARD, "referral", tx);
      return { alreadyReferred: false };
    });

    return res.json({ success: true, ...result });
  } catch (e) {
    const code = e.statusCode || 500;
    if (code >= 500) {
      console.error("[Airdrop Ref]", e.message);
    }
    return res.status(code).json({
      success: false,
      error: code >= 500 ? "ref_error" : e.message
    });
  }
});

module.exports = router;
