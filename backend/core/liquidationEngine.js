// backend/core/liquidationEngine.js
"use strict";

class LiquidationEngine {
  check(position = {}) {
    const entry = Number(position.entry);
    const price = Number(position.price);
    const size = Number(position.size);
    const margin = Number(position.margin);

    if (
      !Number.isFinite(entry) ||
      !Number.isFinite(price) ||
      !Number.isFinite(size) ||
      !Number.isFinite(margin) ||
      size <= 0 ||
      margin <= 0
    ) {
      return false;
    }

    const side = String(position.side || "long").toLowerCase();
    const loss = side === "short" ? (price - entry) * size : (entry - price) * size;

    return loss >= margin;
  }
}

module.exports = new LiquidationEngine();
