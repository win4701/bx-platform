
"use strict";

const ledgerDefault = require("../core/ledger");

const STATUSES = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  PROCESSING: "processing",
  COMPLETED: "completed",
  FAILED: "failed"
});

function requiredId(value, name) {
  const id = String(value ?? "").trim();
  if (!/^\d+$/.test(id) || id === "0") {
    throw new Error(`invalid_${name}`);
  }
  return id;
}

function normalizeAmount(ledger, value) {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error("invalid_amount");
  }

  const amount = ledger.normalizeAmount(String(value ?? ""));

  if (!amount || /^0(?:\.0+)?$/.test(amount)) {
    throw new Error("invalid_amount");
  }

  return amount;
}

class WithdrawEngine {
  constructor(db, ledger = ledgerDefault) {
    if (!db || typeof db.transaction !== "function" ||
        typeof db.query !== "function") {
      throw new Error("invalid_database_adapter");
    }

    if (!ledger || typeof ledger.freeze !== "function" ||
        typeof ledger.unfreeze !== "function") {
      throw new Error("invalid_ledger_adapter");
    }

    this.db = db;
    this.ledger = ledger;
  }

  async writeAudit(tx, { userId, action, meta, ip }) {
    await tx.query(
      `INSERT INTO audit_logs (user_id, action, ip_address, meta)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [
        userId || null,
        action,
        ip || null,
        JSON.stringify(meta || {})
      ]
    );
  }

  async request({ userId, asset, amount, address, ip = null }) {
    userId = requiredId(userId, "user_id");

    if (
      typeof asset !== "string" ||
      !/^[A-Z0-9._-]{2,20}$/.test(asset.trim().toUpperCase())
    ) {
      throw new Error("invalid_asset");
    }

    asset = asset.trim().toUpperCase();
    amount = normalizeAmount(this.ledger, amount);

    if (
      typeof address !== "string" ||
      !address.trim() ||
      address.trim().length > 512
    ) {
      throw new Error("invalid_address");
    }

    address = address.trim();

    return this.db.transaction(async (tx) => {
      const user = await tx.query(
        `SELECT id, banned, frozen
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [userId]
      );

      if (!user.rows.length) {
        throw new Error("user_not_found");
      }

      if (user.rows[0].banned || user.rows[0].frozen) {
        throw new Error("account_blocked");
      }

      await this.ledger.freeze({
        userId,
        asset,
        amount,
        reason: "withdrawal",
        tx
      });

      const result = await tx.query(
        `INSERT INTO withdrawals
         (user_id, asset, amount, address, status, ip_address)
         VALUES ($1, $2, $3::numeric, $4, 'pending', $5)
         RETURNING id`,
        [userId, asset, amount, address, ip]
      );

      const withdrawal = result.rows[0];

      await this.writeAudit(tx, {
        userId,
        action: "withdraw_request",
        ip,
        meta: {
          withdrawId: withdrawal.id,
          asset,
          amount
        }
      });

      return {
        withdrawId: withdrawal.id,
        status: STATUSES.PENDING
      };
    });
  }

  async approve({ withdrawId, adminId, ip = null }) {
    withdrawId = requiredId(withdrawId, "withdraw_id");
    adminId = requiredId(adminId, "admin_id");

    return this.db.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, user_id, asset, amount, status
         FROM withdrawals
         WHERE id = $1
         FOR UPDATE`,
        [withdrawId]
      );

      if (!result.rows.length) {
        throw new Error("withdraw_not_found");
      }

      const withdrawal = result.rows[0];

      if (withdrawal.status !== STATUSES.PENDING) {
        throw new Error("already_processed");
      }

      const admin = await tx.query(
        `SELECT id, role FROM users WHERE id = $1`,
        [adminId]
      );

      if (
        !admin.rows.length ||
        !["admin", "superadmin"].includes(admin.rows[0].role)
      ) {
        throw new Error("admin_required");
      }

      await tx.query(
        `UPDATE withdrawals
         SET status = 'approved',
             approved_by = $2,
             approved_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [withdrawId, adminId]
      );

      await this.writeAudit(tx, {
        userId: adminId,
        action: "withdraw_approved",
        ip,
        meta: {
          withdrawId,
          ownerId: withdrawal.user_id
        }
      });

      return {
        success: true,
        withdrawId,
        status: STATUSES.APPROVED
      };
    });
  }

  async execute({ withdrawId, payoutFn }) {
    withdrawId = requiredId(withdrawId, "withdraw_id");

    if (typeof payoutFn !== "function") {
      throw new Error("invalid_payout_provider");
    }

    // Claim the withdrawal before contacting the provider.
    const withdrawal = await this.db.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, user_id, asset, amount, address, status
         FROM withdrawals
         WHERE id = $1
         FOR UPDATE`,
        [withdrawId]
      );

      if (!result.rows.length) {
        throw new Error("withdraw_not_found");
      }

      const row = result.rows[0];

      if (row.status !== STATUSES.APPROVED) {
        throw new Error("not_approved");
      }

      await tx.query(
        `UPDATE withdrawals
         SET status = 'processing',
             processing_started_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [withdrawId]
      );

      return row;
    });

    let payout;

    try {
      payout = await payoutFn({
        address: withdrawal.address,
        amount: String(withdrawal.amount),
        currency: withdrawal.asset,
        idempotencyKey: `withdrawal:${withdrawal.id}`
      });
    } catch (error) {
      // Refund only after an explicit provider failure.
      await this.db.transaction(async (tx) => {
        const locked = await tx.query(
          `SELECT id, user_id, asset, amount, status
           FROM withdrawals
           WHERE id = $1
           FOR UPDATE`,
          [withdrawId]
        );

        if (
          !locked.rows.length ||
          locked.rows[0].status !== STATUSES.PROCESSING
        ) {
          throw new Error("withdrawal_state_changed");
        }

        const row = locked.rows[0];

        await this.ledger.unfreeze({
          userId: row.user_id,
          asset: row.asset,
          amount: String(row.amount),
          reason: "withdrawal_failed",
          tx
        });

        await tx.query(
          `UPDATE withdrawals
           SET status = 'failed',
               failure_reason = $2,
               processed_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [
            withdrawId,
            String(error.message || "payout_failed").slice(0, 500)
          ]
        );

        await this.writeAudit(tx, {
          userId: row.user_id,
          action: "withdraw_failed",
          meta: {
            withdrawId,
            reason: String(error.message || "payout_failed").slice(0, 200)
          }
        });
      });

      throw error;
    }

    const payoutId = payout &&
      (payout.payout_id || payout.id || payout.tx_hash);

    // Ambiguous provider response: keep funds reserved for reconciliation.
    if (typeof payoutId !== "string" || !payoutId.trim()) {
      throw new Error(
        "payout_reference_missing_reconciliation_required"
      );
    }

    // If this transaction fails after provider success, do not refund.
    await this.db.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, user_id, asset, amount, status
         FROM withdrawals
         WHERE id = $1
         FOR UPDATE`,
        [withdrawId]
      );

      if (
        !result.rows.length ||
        result.rows[0].status !== STATUSES.PROCESSING
      ) {
        throw new Error("withdrawal_state_changed_after_payout");
      }

      const row = result.rows[0];

      // Consume the locked amount and reduce the total balance.
      const settled = await tx.query(
        `UPDATE wallet_balances
         SET balance = balance - $1::numeric,
             locked = locked - $1::numeric,
             updated_at = NOW()
         WHERE user_id = $2
           AND asset = $3
           AND locked >= $1::numeric
           AND balance >= $1::numeric
         RETURNING user_id`,
        [String(row.amount), row.user_id, row.asset]
      );

      if (!settled.rows.length) {
        throw new Error("withdrawal_locked_balance_inconsistent");
      }

      await tx.query(
        `INSERT INTO wallet_transactions
         (user_id, asset, amount, type, reason, meta)
         VALUES ($1, $2, $3::numeric, 'debit',
                 'withdrawal_completed', $4::jsonb)`,
        [
          row.user_id,
          row.asset,
          String(row.amount),
          JSON.stringify({ withdrawId })
        ]
      );

      await tx.query(
        `UPDATE withdrawals
         SET status = 'completed',
             tx_hash = $2,
             processed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [withdrawId, payoutId.trim()]
      );

      await this.writeAudit(tx, {
        userId: row.user_id,
        action: "withdraw_completed",
        meta: {
          withdrawId,
          payoutId: payoutId.trim()
        }
      });
    });

    return {
      success: true,
      withdrawId,
      status: STATUSES.COMPLETED,
      payoutId: payoutId.trim()
    };
  }

  // Manual refund after confirming that the provider did not pay.
  async refund({
    withdrawId,
    reason = "provider_confirmed_not_paid"
  }) {
    withdrawId = requiredId(withdrawId, "withdraw_id");

    return this.db.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, user_id, asset, amount, status
         FROM withdrawals
         WHERE id = $1
         FOR UPDATE`,
        [withdrawId]
      );

      if (!result.rows.length) {
        throw new Error("withdraw_not_found");
      }

      const row = result.rows[0];

      if (
        ![STATUSES.APPROVED, STATUSES.PROCESSING].includes(row.status)
      ) {
        throw new Error("withdrawal_not_refundable");
      }

      await this.ledger.unfreeze({
        userId: row.user_id,
        asset: row.asset,
        amount: String(row.amount),
        reason: "withdrawal_refund",
        tx
      });

      await tx.query(
        `UPDATE withdrawals
         SET status = 'failed',
             failure_reason = $2,
             processed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [withdrawId, String(reason).slice(0, 500)]
      );

      await this.writeAudit(tx, {
        userId: row.user_id,
        action: "withdraw_refunded",
        meta: { withdrawId, reason }
      });

      return {
        success: true,
        withdrawId,
        status: STATUSES.FAILED
      };
    });
  }
}

WithdrawEngine.STATUSES = STATUSES;

module.exports = WithdrawEngine;
