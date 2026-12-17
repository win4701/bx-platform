"use strict";

/* =========================================================
   BLOXIO BALANCE ENGINE — HARDENED CORE
========================================================= */

const ledger = require("./ledger");

class BalanceEngine {
  constructor(walletRepo, db) {
    this.wallet = walletRepo;
    this.db = db;
  }

  validate(amount) {
    return ledger.normalizeAmount(amount, "amount");
  }

  async lock({ userId, asset, amount, reason = "order_lock", tx }) {
    const normalizedAmount = this.validate(amount);
    const normalizedAsset = ledger.normalizeAsset(asset);

    if (typeof ledger.freeze === "function") {
      return ledger.freeze({
        userId,
        asset: normalizedAsset,
        amount: normalizedAmount,
        reason,
        tx
      });
    }

    if (this.wallet && typeof this.wallet.lock === "function") {
      return this.wallet.lock(userId, normalizedAsset, normalizedAmount, tx || this.db);
    }

    throw new Error("balance_lock_unavailable");
  }

  async unlock({ userId, asset, amount, reason = "order_unlock", tx }) {
    const normalizedAmount = this.validate(amount);
    const normalizedAsset = ledger.normalizeAsset(asset);

    if (typeof ledger.unfreeze === "function") {
      return ledger.unfreeze({
        userId,
        asset: normalizedAsset,
        amount: normalizedAmount,
        reason,
        tx
      });
    }

    if (this.wallet && typeof this.wallet.unlock === "function") {
      return this.wallet.unlock(userId, normalizedAsset, normalizedAmount, tx || this.db);
    }

    throw new Error("balance_unlock_unavailable");
  }

  async transfer({ from, to, asset, amount, reason = "internal_transfer", tx }) {
    const normalizedAmount = this.validate(amount);
    const normalizedAsset = ledger.normalizeAsset(asset);

    return ledger.transfer({
      fromUser: from,
      toUser: to,
      asset: normalizedAsset,
      amount: normalizedAmount,
      reason,
      tx
    });
  }

  async safe(fn) {
    if (typeof this.db?.transaction === "function") {
      return this.db.transaction(fn);
    }

    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
}

module.exports = BalanceEngine;
