// backend/core/feeEngine.js
"use strict";

const config = require("../config");

class FeeEngine {
  calculate(amount, type = "taker") {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error("INVALID_FEE_AMOUNT");
    }

    const rate =
      type === "maker"
        ? Number(config?.trading?.fee?.maker ?? 0)
        : Number(config?.trading?.fee?.taker ?? 0);

    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error("INVALID_FEE_RATE");
    }

    return Number((numericAmount * rate).toFixed(8));
  }
}

module.exports = new FeeEngine();
