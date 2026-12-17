"use strict";

/* =========================================================
   BLOXIO ADMIN ROUTES — SECURED & HARDENED
========================================================= */

const express = require("express");
const router = express.Router();

function requireAdmin(req, res, next) {
  const role = String(req.user?.role || "").toLowerCase();
  if (!req.user || (role !== "admin" && role !== "superadmin")) {
    return res.status(403).json({ success: false, error: "forbidden" });
  }
  return next();
}

async function logAction(db, adminId, action, meta = {}) {
  try {
    await db.query(
      `INSERT INTO audit_logs (user_id, action, meta)
       VALUES ($1, $2, $3::jsonb)`,
      [adminId, action, JSON.stringify(meta)]
    );
  } catch (e) {
    console.error("[ADMIN AUDIT ERROR]", e.message);
  }
}

function isValidUserId(userId) {
  return userId !== undefined && userId !== null && String(userId).trim().length > 0;
}

module.exports = (db) => {
  router.get("/dashboard", requireAdmin, async (_req, res) => {
    try {
      const users = await db.query(`SELECT COUNT(*) FROM users`);
      const active = await db.query(
        `SELECT COUNT(*) FROM users WHERE last_login_at > NOW() - INTERVAL '1 day'`
      );
      const volume = await db.query(`SELECT COALESCE(SUM(amount), 0) AS total FROM deposits`);
      const revenue = await db.query(`SELECT COALESCE(SUM(fee), 0) AS total FROM transactions`);

      return res.json({
        success: true,
        users: Number(users.rows[0]?.count || 0),
        active: Number(active.rows[0]?.count || 0),
        volume: String(volume.rows[0]?.total ?? "0"),
        revenue: String(revenue.rows[0]?.total ?? "0")
      });
    } catch (e) {
      console.error("[ADMIN DASHBOARD]", e.message);
      return res.status(500).json({ success: false, error: "dashboard_error" });
    }
  });

  router.post("/user/ban", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isValidUserId(userId)) {
        return res.status(400).json({ success: false, error: "missing_user" });
      }
      await db.query(`UPDATE users SET banned = true, updated_at = NOW() WHERE id = $1`, [userId]);
      await logAction(db, req.user.id, "user_ban", { userId });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN USER BAN]", e.message);
      return res.status(500).json({ success: false, error: "user_ban_failed" });
    }
  });

  router.post("/user/unban", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isValidUserId(userId)) {
        return res.status(400).json({ success: false, error: "missing_user" });
      }
      await db.query(`UPDATE users SET banned = false, updated_at = NOW() WHERE id = $1`, [userId]);
      await logAction(db, req.user.id, "user_unban", { userId });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN USER UNBAN]", e.message);
      return res.status(500).json({ success: false, error: "user_unban_failed" });
    }
  });

  // Disabled direct balance mutation on users table; use canonical wallet/ledger workflows
  router.post("/wallet/add", requireAdmin, (_req, res) => {
    return res.status(410).json({ success: false, error: "legacy_wallet_admin_endpoint_disabled" });
  });

  router.post("/wallet/remove", requireAdmin, (_req, res) => {
    return res.status(410).json({ success: false, error: "legacy_wallet_admin_endpoint_disabled" });
  });

  router.post("/airdrop/update", requireAdmin, async (req, res) => {
    try {
      const { reward } = req.body || {};
      if (reward === undefined || reward === null || String(reward).trim() === "") {
        return res.status(400).json({ success: false, error: "missing_reward" });
      }
      await db.query(`UPDATE system_settings SET value = $1 WHERE key = 'airdrop_reward'`, [String(reward)]);
      await logAction(db, req.user.id, "airdrop_update", { reward });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN AIRDROP]", e.message);
      return res.status(500).json({ success: false, error: "airdrop_update_failed" });
    }
  });

  router.post("/mining/update", requireAdmin, async (req, res) => {
    try {
      const { rate } = req.body || {};
      if (rate === undefined || rate === null || String(rate).trim() === "") {
        return res.status(400).json({ success: false, error: "missing_rate" });
      }
      await db.query(`UPDATE system_settings SET value = $1 WHERE key = 'mining_rate'`, [String(rate)]);
      await logAction(db, req.user.id, "mining_update", { rate });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN MINING]", e.message);
      return res.status(500).json({ success: false, error: "mining_update_failed" });
    }
  });

  router.post("/market/update", requireAdmin, async (req, res) => {
    try {
      const { symbol = "BTC", price } = req.body || {};
      const numericPrice = Number(price);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ success: false, error: "invalid_price" });
      }
      await db.query(`UPDATE market SET price = $1 WHERE symbol = $2`, [numericPrice, String(symbol).toUpperCase()]);
      await logAction(db, req.user.id, "market_update", { symbol, price: numericPrice });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN MARKET]", e.message);
      return res.status(500).json({ success: false, error: "market_update_failed" });
    }
  });

  router.post("/casino/update", requireAdmin, async (req, res) => {
    try {
      const { rtp } = req.body || {};
      if (rtp === undefined || rtp === null || String(rtp).trim() === "") {
        return res.status(400).json({ success: false, error: "missing_rtp" });
      }
      await db.query(`UPDATE system_settings SET value = $1 WHERE key = 'casino_rtp'`, [String(rtp)]);
      await logAction(db, req.user.id, "casino_update", { rtp });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN CASINO]", e.message);
      return res.status(500).json({ success: false, error: "casino_update_failed" });
    }
  });

  router.get("/logs", requireAdmin, async (_req, res) => {
    try {
      const logs = await db.query(
        `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50`
      );
      return res.json({ success: true, logs: logs.rows });
    } catch (e) {
      console.error("[ADMIN LOGS]", e.message);
      return res.status(500).json({ success: false, error: "logs_error" });
    }
  });

  router.post("/system/freeze-user", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isValidUserId(userId)) {
        return res.status(400).json({ success: false, error: "missing_user" });
      }
      await db.query(`UPDATE users SET frozen = true, updated_at = NOW() WHERE id = $1`, [userId]);
      await logAction(db, req.user.id, "user_freeze", { userId });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN FREEZE]", e.message);
      return res.status(500).json({ success: false, error: "freeze_failed" });
    }
  });

  router.post("/system/unfreeze-user", requireAdmin, async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isValidUserId(userId)) {
        return res.status(400).json({ success: false, error: "missing_user" });
      }
      await db.query(`UPDATE users SET frozen = false, updated_at = NOW() WHERE id = $1`, [userId]);
      await logAction(db, req.user.id, "user_unfreeze", { userId });
      return res.json({ success: true });
    } catch (e) {
      console.error("[ADMIN UNFREEZE]", e.message);
      return res.status(500).json({ success: false, error: "unfreeze_failed" });
    }
  });

  return router;
};
