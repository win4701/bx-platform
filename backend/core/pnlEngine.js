// backend/core/pnlEngine.js
"use strict";

class PnLEngine {
  calculate(trades = []) {
    if (!Array.isArray(trades)) {
      throw new Error("TRADES_MUST_BE_ARRAY");
    }

    let pnl = 0;

    for (const t of trades) {
      const entry = Number(t?.buy_price ?? t?.entry_price);
      const exit = Number(t?.sell_price ?? t?.exit_price);
      const amount = Number(t?.amount ?? t?.size);

      if (!Number.isFinite(entry) || !Number.isFinite(exit) || !Number.isFinite(amount) || amount <= 0) {
        continue;
      }

      const side = String(t?.side || "long").toLowerCase();
      const diff = side === "short" ? entry - exit : exit - entry;
      pnl += diff * amount;
    }

    return Number(pnl.toFixed(8));
  }
}

module.exports = new PnLEngine();
