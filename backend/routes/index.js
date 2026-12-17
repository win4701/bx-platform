"use strict";

/* =========================================================
   BLOXIO ROUTES AGGREGATOR
========================================================= */

const express = require("express");

const authRoutes = require("./auth.routes");
const walletRoutes = require("./wallet.routes");
const tradeRoutes = require("./trade.routes");
const marketRoutes = require("./market.routes");
const paymentsRoutes = require("./payments.routes");
const miningRoutes = require("./mining.routes");
const casinoRoutes = require("./casino.routes");
const airdropRoutes = require("./airdrop.routes");
const notificationsRoutes = require("./notifications.routes");
const adminRoutes = require("./admin.routes");

const router = express.Router();

router.get("/health", (_req, res) => {
  return res.status(200).json({
    ok: true,
    service: "BLOXIO",
    timestamp: new Date().toISOString()
  });
});

router.use("/auth", authRoutes);
router.use("/wallet", walletRoutes);
router.use("/trade", tradeRoutes);
router.use("/market", marketRoutes);
router.use("/payments", paymentsRoutes);
router.use("/mining", miningRoutes);
router.use("/casino", casinoRoutes);
router.use("/airdrop", airdropRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/admin", adminRoutes);

module.exports = router;
