"use strict";

/* =========================================================
   BLOXIO WALLET ENGINE — HARDENED
========================================================= */

const ledger = require("./ledger");
const riskEngine = require("./riskEngine");

class WalletEngine {
  constructor(db) {
    this.db = db;
  }

  async transfer({ from, to, asset = "BX", amount, ip }) {
    const senderId = ledger.normalizeUserId ? ledger.normalizeUserId(from, "from") : String(from || "").trim();
    const recipientId = ledger.normalizeUserId ? ledger.normalizeUserId(to, "to") : String(to || "").trim();

    if (!senderId || !recipientId) {
      throw new Error("invalid_users");
    }

    if (senderId === recipientId) {
      throw new Error("self_transfer_not_allowed");
    }

    const normalizedAmount = ledger.normalizeAmount(amount, "amount");
    const normalizedAsset = ledger.normalizeAsset(asset);

    if (riskEngine && typeof riskEngine.fullCheck === "function") {
      await riskEngine.fullCheck({
        userId: senderId,
        amount: normalizedAmount,
        type: "transfer"
      });
    }

    const client = await this.db.connect();

    try {
      await client.query("BEGIN");

      const sortedIds = [senderId, recipientId].sort((a, b) =>
        BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0
      );

      const users = await client.query(
        `
        SELECT id, banned, frozen
        FROM users
        WHERE id = ANY($1)
        ORDER BY id ASC
        FOR UPDATE
        `,
        [sortedIds]
      );

      if (users.rows.length !== 2) {
        throw new Error("user_not_found");
      }

      const sender = users.rows.find((u) => String(u.id) === senderId);
      const recipient = users.rows.find((u) => String(u.id) === recipientId);

      if (!sender || !recipient) {
        throw new Error("user_not_found");
      }

      if (sender.banned || sender.frozen) {
        throw new Error("account_restricted");
      }

      await ledger.transfer({
        fromUser: senderId,
        toUser: recipientId,
        asset: normalizedAsset,
        amount: normalizedAmount,
        reason: "transfer",
        tx: client
      });

      await client.query(
        `
        INSERT INTO transactions (from_id, to_id, asset, amount, type, ip)
        VALUES ($1, $2, $3, $4::numeric, 'transfer', $5)
        `,
        [senderId, recipientId, normalizedAsset, normalizedAmount, ip || null]
      );

      await client.query(
        `
        INSERT INTO audit_logs (user_id, action, meta)
        VALUES ($1, 'transfer', $2::jsonb)
        `,
        [
          senderId,
          JSON.stringify({
            to: recipientId,
            asset: normalizedAsset,
            amount: normalizedAmount
          })
        ]
      );

      await client.query("COMMIT");

      try {
        global.WS?.send?.(senderId, { type: "wallet_update" });
        global.WS?.send?.(recipientId, { type: "wallet_update" });
      } catch (_) {}

      return { success: true };
    } catch (e) {
      await client.query("ROLLBACK");

      try {
        await this.db.query(
          `
          INSERT INTO fraud_logs (user_id, reason)
          VALUES ($1, $2)
          `,
          [senderId, e.message]
        );
      } catch (_) {}

      throw e;
    } finally {
      client.release();
    }
  }
}

module.exports = WalletEngine;
