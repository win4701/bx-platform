"use strict";

/* =========================================================
   BLOXIO LEDGER ENGINE
   Version: 10.0
   PostgreSQL / NUMERIC-safe accounting
   ========================================================= */

const db = require("../database");
const config = require("../config");

/* =========================================================
   CONSTANTS
   ========================================================= */

const DEFAULT_BASE_ASSET = "BX";
const DEFAULT_QUOTE_ASSET = "USDC";

const MAX_DECIMAL_SCALE = 18;
const MAX_INTEGER_DIGITS = 18;


/* =========================================================
   ERRORS
   ========================================================= */

function ledgerError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
}


/* =========================================================
   VALIDATION
   ========================================================= */

function normalizeAmount(value, field = "amount") {
    if (typeof value !== "string" && typeof value !== "number") {
        throw ledgerError("invalid_" + field);
    }

    if (typeof value === "number" && !Number.isFinite(value)) {
        throw ledgerError("invalid_" + field);
    }

    const amount = String(value).trim();

    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(amount)) {
        throw ledgerError("invalid_" + field);
    }

    const parts = amount.split(".");
    const integerPart = parts[0];
    const decimalPart = parts[1] || "";

    if (
        integerPart.length > MAX_INTEGER_DIGITS ||
        decimalPart.length > MAX_DECIMAL_SCALE
    ) {
        throw ledgerError("amount_precision_exceeded");
    }

    if (!/[1-9]/.test(amount)) {
        throw ledgerError("invalid_" + field);
    }

    return amount;
}


function normalizeRate(value) {
    const rate = normalizeNonNegative(value, "fee_rate");

    if (rate === null) {
        throw ledgerError("invalid_fee_rate");
    }

    return rate;
}


function normalizeNonNegative(value, field) {
    if (typeof value !== "string" && typeof value !== "number") {
        throw ledgerError("invalid_" + field);
    }

    if (typeof value === "number" && !Number.isFinite(value)) {
        throw ledgerError("invalid_" + field);
    }

    const result = String(value).trim();

    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(result)) {
        throw ledgerError("invalid_" + field);
    }

    const parts = result.split(".");

    if (
        parts[0].length > MAX_INTEGER_DIGITS ||
        (parts[1] || "").length > MAX_DECIMAL_SCALE
    ) {
        throw ledgerError("invalid_" + field);
    }

    return result;
}


function normalizeUserId(value, field = "user_id") {
    const id = String(value ?? "");

    if (!/^[1-9]\d*$/.test(id)) {
        throw ledgerError("invalid_" + field);
    }

    const numericId = Number(id);

    if (!Number.isSafeInteger(numericId)) {
        throw ledgerError("invalid_" + field);
    }

    return id;
}


function normalizeAsset(value) {
    if (typeof value !== "string") {
        throw ledgerError("invalid_asset");
    }

    const asset = value.trim().toUpperCase();

    if (!/^[A-Z0-9][A-Z0-9._-]{0,19}$/.test(asset)) {
        throw ledgerError("invalid_asset");
    }

    return asset;
}


function normalizeReason(value, fallback = "system") {
    if (value === undefined || value === null) {
        return fallback;
    }

    if (typeof value !== "string") {
        throw ledgerError("invalid_reason");
    }

    const reason = value.trim();

    if (!reason || reason.length > 500) {
        throw ledgerError("invalid_reason");
    }

    return reason;
}


/* =========================================================
   TRANSACTION MANAGER
   ========================================================= */

async function executeTransaction(operation, tx) {
    if (tx) {
        if (typeof tx.query !== "function") {
            throw ledgerError("invalid_transaction_client");
        }

        return operation(tx);
    }

    if (typeof db.transaction !== "function") {
        throw ledgerError("database_transaction_unavailable");
    }

    return db.transaction(operation);
}


/* =========================================================
   POST-COMMIT NOTIFICATIONS
   ========================================================= */

function notifyWalletUpdates(userIds) {
    const uniqueIds = [...new Set(userIds.map(String))];

    for (const userId of uniqueIds) {
        try {
            global.WS?.send(userId, {
                type: "wallet_update"
            });
        } catch (error) {
            // WebSocket failure must never reverse a committed transaction.
        }
    }
}


/* =========================================================
   BALANCE HELPERS
   ========================================================= */

async function ensureBalance(client, userId, asset) {
    await client.query(
        `
        INSERT INTO wallet_balances
            (user_id, asset, balance, locked)
        VALUES
            ($1, $2, 0, 0)
        ON CONFLICT (user_id, asset) DO NOTHING
        `,
        [userId, asset]
    );
}


async function lockBalance(client, userId, asset) {
    const result = await client.query(
        `
        SELECT user_id, asset, balance, locked
        FROM wallet_balances
        WHERE user_id = $1
          AND asset = $2
        FOR UPDATE
        `,
        [userId, asset]
    );

    if (!result.rows.length) {
        throw ledgerError("wallet_balance_not_found");
    }

    return result.rows[0];
}


async function lockBalancesInOrder(client, entries) {
    const sorted = [...entries].sort((a, b) => {
        const userCompare = BigInt(a.userId) < BigInt(b.userId) ? -1 :
            BigInt(a.userId) > BigInt(b.userId) ? 1 : 0;

        if (userCompare !== 0) return userCompare;

        return a.asset.localeCompare(b.asset);
    });

    for (const entry of sorted) {
        await lockBalance(client, entry.userId, entry.asset);
    }
}


/* =========================================================
   LEDGER RECORDS
   ========================================================= */

async function recordTransaction(
    client,
    {
        userId,
        asset,
        amount,
        type,
        reason,
        meta = {}
    }
) {
    await client.query(
        `
        INSERT INTO wallet_transactions
            (user_id, asset, amount, type, reason, meta)
        VALUES
            ($1, $2, $3::numeric, $4, $5, $6::jsonb)
        `,
        [
            userId,
            asset,
            amount,
            type,
            reason,
            JSON.stringify(meta)
        ]
    );
}


/* =========================================================
   CREDIT
   ========================================================= */

async function credit({
    userId,
    asset,
    amount,
    reason = "system",
    tx
}) {
    userId = normalizeUserId(userId);
    asset = normalizeAsset(asset);
    amount = normalizeAmount(amount);
    reason = normalizeReason(reason);

    const result = await executeTransaction(async (client) => {
        await ensureBalance(client, userId, asset);

        const update = await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance + $1::numeric
            WHERE user_id = $2
              AND asset = $3
            RETURNING balance, locked
            `,
            [amount, userId, asset]
        );

        if (!update.rows.length) {
            throw ledgerError("wallet_balance_update_failed");
        }

        await recordTransaction(client, {
            userId,
            asset,
            amount,
            type: "credit",
            reason
        });

        return update.rows[0];
    }, tx);

    if (!tx) notifyWalletUpdates([userId]);

    return result;
}


/* =========================================================
   DEBIT
   Available balance = balance - locked
   ========================================================= */

async function debit({
    userId,
    asset,
    amount,
    reason = "system",
    tx
}) {
    userId = normalizeUserId(userId);
    asset = normalizeAsset(asset);
    amount = normalizeAmount(amount);
    reason = normalizeReason(reason);

    const result = await executeTransaction(async (client) => {
        await ensureBalance(client, userId, asset);

        const update = await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance - $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND balance - locked >= $1::numeric
            RETURNING balance, locked
            `,
            [amount, userId, asset]
        );

        if (!update.rows.length) {
            throw ledgerError("insufficient_available_balance");
        }

        await recordTransaction(client, {
            userId,
            asset,
            amount,
            type: "debit",
            reason
        });

        return update.rows[0];
    }, tx);

    if (!tx) notifyWalletUpdates([userId]);

    return result;
}


/* =========================================================
   FREEZE
   Move available funds into locked funds.
   Total balance remains unchanged.
   ========================================================= */

async function freeze({
    userId,
    asset,
    amount,
    reason = "order",
    tx
}) {
    userId = normalizeUserId(userId);
    asset = normalizeAsset(asset);
    amount = normalizeAmount(amount);
    reason = normalizeReason(reason);

    const result = await executeTransaction(async (client) => {
        await ensureBalance(client, userId, asset);

        const update = await client.query(
            `
            UPDATE wallet_balances
            SET locked = locked + $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND balance - locked >= $1::numeric
            RETURNING balance, locked
            `,
            [amount, userId, asset]
        );

        if (!update.rows.length) {
            throw ledgerError("insufficient_available_balance");
        }

        await recordTransaction(client, {
            userId,
            asset,
            amount,
            type: "freeze",
            reason
        });

        return update.rows[0];
    }, tx);

    if (!tx) notifyWalletUpdates([userId]);

    return result;
}


/* =========================================================
   UNFREEZE
   Move locked funds back to available funds.
   Total balance remains unchanged.
   ========================================================= */

async function unfreeze({
    userId,
    asset,
    amount,
    reason = "release",
    tx
}) {
    userId = normalizeUserId(userId);
    asset = normalizeAsset(asset);
    amount = normalizeAmount(amount);
    reason = normalizeReason(reason);

    const result = await executeTransaction(async (client) => {
        const update = await client.query(
            `
            UPDATE wallet_balances
            SET locked = locked - $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND locked >= $1::numeric
            RETURNING balance, locked
            `,
            [amount, userId, asset]
        );

        if (!update.rows.length) {
            throw ledgerError("insufficient_locked_balance");
        }

        await recordTransaction(client, {
            userId,
            asset,
            amount,
            type: "unfreeze",
            reason
        });

        return update.rows[0];
    }, tx);

    if (!tx) notifyWalletUpdates([userId]);

    return result;
}


/* =========================================================
   TRADE SETTLEMENT
   Buyer:
     - spends locked quote asset
     - receives base asset

   Seller:
     - spends locked base asset
     - receives quote asset minus fee

   Fee:
     - credited to feeRecipientId
   ========================================================= */

async function trade({
    buyerId,
    sellerId,

    price,
    amount,

    baseAsset = DEFAULT_BASE_ASSET,
    quoteAsset = DEFAULT_QUOTE_ASSET,

    feeRate,
    feeRecipientId,

    pair,
    tx
}) {
    buyerId = normalizeUserId(buyerId, "buyer_id");
    sellerId = normalizeUserId(sellerId, "seller_id");

    if (buyerId === sellerId) {
        throw ledgerError("trade_users_must_be_different");
    }

    price = normalizeAmount(price, "price");
    amount = normalizeAmount(amount);

    baseAsset = normalizeAsset(baseAsset);
    quoteAsset = normalizeAsset(quoteAsset);

    if (baseAsset === quoteAsset) {
        throw ledgerError("trade_assets_must_be_different");
    }

    const configuredRate = feeRate ??
        config?.trading?.fee?.taker ??
        "0";

    feeRate = normalizeRate(configuredRate);

    const normalizedFeeRate = Number(feeRate);

    if (!Number.isFinite(normalizedFeeRate) || normalizedFeeRate > 1) {
        throw ledgerError("invalid_fee_rate");
    }

    const feeRateId = feeRate;

    const calculatedPair = pair ||
        `${baseAsset}/${quoteAsset}`;

    if (
        typeof calculatedPair !== "string" ||
        !/^[A-Z0-9._/-]{3,50}$/i.test(calculatedPair)
    ) {
        throw ledgerError("invalid_trading_pair");
    }

    const result = await executeTransaction(async (client) => {
        await ensureBalance(client, buyerId, quoteAsset);
        await ensureBalance(client, buyerId, baseAsset);

        await ensureBalance(client, sellerId, baseAsset);
        await ensureBalance(client, sellerId, quoteAsset);

        const hasFee = feeRate !== "0" &&
            Number(feeRate) > 0;

        let treasuryId = null;

        if (hasFee) {
            if (!feeRecipientId) {
                throw ledgerError("fee_recipient_required");
            }

            treasuryId = normalizeUserId(
                feeRecipientId,
                "fee_recipient_id"
            );

            if (
                treasuryId === buyerId ||
                treasuryId === sellerId
            ) {
                throw ledgerError("invalid_fee_recipient");
            }

            await ensureBalance(client, treasuryId, quoteAsset);
        }

        const lockEntries = [
            { userId: buyerId, asset: quoteAsset },
            { userId: buyerId, asset: baseAsset },
            { userId: sellerId, asset: baseAsset },
            { userId: sellerId, asset: quoteAsset }
        ];

        if (treasuryId) {
            lockEntries.push({
                userId: treasuryId,
                asset: quoteAsset
            });
        }

        await lockBalancesInOrder(client, lockEntries);

        /* Calculate gross value and fee in PostgreSQL. */

        const calculation = await client.query(
            `
            SELECT
                ($1::numeric * $2::numeric) AS gross,
                ($1::numeric * $2::numeric * $3::numeric) AS fee
            `,
            [price, amount, feeRateId]
        );

        const gross = calculation.rows[0].gross;
        const fee = calculation.rows[0].fee;

        const net = await client.query(
            `
            SELECT
                ($1::numeric - $2::numeric) AS net
            `,
            [gross, fee]
        );

        const sellerReceives = net.rows[0].net;

        if (Number(sellerReceives) <= 0) {
            throw ledgerError("trade_net_amount_invalid");
        }

        /* Buyer spends locked quote asset. */

        const buyerDebit = await client.query(
            `
            UPDATE wallet_balances
            SET
                balance = balance - $1::numeric,
                locked = locked - $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND locked >= $1::numeric
              AND balance >= $1::numeric
            RETURNING user_id
            `,
            [gross, buyerId, quoteAsset]
        );

        if (!buyerDebit.rows.length) {
            throw ledgerError("buyer_locked_balance_insufficient");
        }

        /* Buyer receives base asset. */

        await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance + $1::numeric
            WHERE user_id = $2
              AND asset = $3
            `,
            [amount, buyerId, baseAsset]
        );

        /* Seller spends locked base asset. */

        const sellerDebit = await client.query(
            `
            UPDATE wallet_balances
            SET
                balance = balance - $1::numeric,
                locked = locked - $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND locked >= $1::numeric
              AND balance >= $1::numeric
            RETURNING user_id
            `,
            [amount, sellerId, baseAsset]
        );

        if (!sellerDebit.rows.length) {
            throw ledgerError("seller_locked_balance_insufficient");
        }

        /* Seller receives quote asset after fee. */

        await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance + $1::numeric
            WHERE user_id = $2
              AND asset = $3
            `,
            [sellerReceives, sellerId, quoteAsset]
        );

        /* Credit fee to the treasury wallet. */

        if (hasFee && Number(fee) > 0) {
            await client.query(
                `
                UPDATE wallet_balances
                SET balance = balance + $1::numeric
                WHERE user_id = $2
                  AND asset = $3
                `,
                [fee, treasuryId, quoteAsset]
            );
        }

        /* Buyer ledger entries. */

        await recordTransaction(client, {
            userId: buyerId,
            asset: quoteAsset,
            amount: gross,
            type: "trade_buy",
            reason: "trade_settlement",
            meta: {
                pair: calculatedPair,
                side: "buy"
            }
        });

        await recordTransaction(client, {
            userId: buyerId,
            asset: baseAsset,
            amount,
            type: "trade_buy",
            reason: "trade_settlement",
            meta: {
                pair: calculatedPair,
                side: "buy"
            }
        });

        /* Seller ledger entries. */

        await recordTransaction(client, {
            userId: sellerId,
            asset: baseAsset,
            amount,
            type: "trade_sell",
            reason: "trade_settlement",
            meta: {
                pair: calculatedPair,
                side: "sell"
            }
        });

        await recordTransaction(client, {
            userId: sellerId,
            asset: quoteAsset,
            amount: sellerReceives,
            type: "trade_sell",
            reason: "trade_settlement",
            meta: {
                pair: calculatedPair,
                side: "sell",
                gross,
                fee
            }
        });

        /* Treasury ledger entry. */

        if (hasFee && Number(fee) > 0) {
            await recordTransaction(client, {
                userId: treasuryId,
                asset: quoteAsset,
                amount: fee,
                type: "trade_fee",
                reason: "trading_fee",
                meta: {
                    pair: calculatedPair,
                    buyerId,
                    sellerId
                }
            });
        }

        /* Record executed trade. */

        const tradeRecord = await client.query(
            `
            INSERT INTO trades
                (
                    pair,
                    maker_id,
                    taker_id,
                    side,
                    price,
                    amount,
                    fee
                )
            VALUES
                ($1, $2, $3, 'buy', $4::numeric, $5::numeric, $6::numeric)
            RETURNING id, trade_uuid, created_at
            `,
            [
                calculatedPair,
                sellerId,
                buyerId,
                price,
                amount,
                fee
            ]
        );

        return {
            trade: tradeRecord.rows[0],
            pair: calculatedPair,
            baseAsset,
            quoteAsset,
            price,
            amount,
            gross,
            fee,
            sellerReceives
        };
    }, tx);

    if (!tx) {
        const ids = [buyerId, sellerId];

        if (feeRecipientId) {
            ids.push(normalizeUserId(feeRecipientId));
        }

        notifyWalletUpdates(ids);
    }

    return result;
}


/* =========================================================
   INTERNAL TRANSFER
   ========================================================= */

async function transfer({
    fromUser,
    toUser,
    asset,
    amount,
    reason = "internal_transfer",
    tx
}) {
    fromUser = normalizeUserId(fromUser, "from_user");
    toUser = normalizeUserId(toUser, "to_user");

    if (fromUser === toUser) {
        throw ledgerError("transfer_users_must_be_different");
    }

    asset = normalizeAsset(asset);
    amount = normalizeAmount(amount);
    reason = normalizeReason(reason);

    const result = await executeTransaction(async (client) => {
        await ensureBalance(client, fromUser, asset);
        await ensureBalance(client, toUser, asset);

        await lockBalancesInOrder(client, [
            { userId: fromUser, asset },
            { userId: toUser, asset }
        ]);

        const debitResult = await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance - $1::numeric
            WHERE user_id = $2
              AND asset = $3
              AND balance - locked >= $1::numeric
            RETURNING balance
            `,
            [amount, fromUser, asset]
        );

        if (!debitResult.rows.length) {
            throw ledgerError("insufficient_available_balance");
        }

        const creditResult = await client.query(
            `
            UPDATE wallet_balances
            SET balance = balance + $1::numeric
            WHERE user_id = $2
              AND asset = $3
            RETURNING balance
            `,
            [amount, toUser, asset]
        );

        if (!creditResult.rows.length) {
            throw ledgerError("recipient_wallet_not_found");
        }

        await recordTransaction(client, {
            userId: fromUser,
            asset,
            amount,
            type: "transfer_out",
            reason,
            meta: {
                toUser
            }
        });

        await recordTransaction(client, {
            userId: toUser,
            asset,
            amount,
            type: "transfer_in",
            reason,
            meta: {
                fromUser
            }
        });

        return {
            asset,
            amount,
            fromUser,
            toUser
        };
    }, tx);

    if (!tx) {
        notifyWalletUpdates([fromUser, toUser]);
    }

    return result;
}


/* =========================================================
   EXPORTS
   ========================================================= */

module.exports = {
    credit,
    debit,
    freeze,
    unfreeze,
    trade,
    transfer,

    // Exposed for controlled internal use and testing.
    ensureBalance,
    normalizeAmount,
    normalizeAsset
};
