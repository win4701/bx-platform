"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const {
  NowPaymentsEngine,
  sortObject,
  validateAmount
} = require("../Services/nowPayments");

describe("NOWPayments Signature Verification & Amount Validation", () => {
  it("validates decimal amounts and rejects precision overflow or zero", () => {
    assert.equal(validateAmount("25.50", 2), "25.50");
    assert.throws(() => validateAmount("0", 2), /invalid_amount/);
    assert.throws(() => validateAmount("1.234", 2), /amount_precision_exceeded/);
  });

  it("verifies valid IPN HMAC-SHA512 signature and rejects tampered payloads", () => {
    const secret = "test_ipn_secret_key_123456";
    const engine = new NowPaymentsEngine({
      apiKey: "test_api_key",
      ipnSecret: secret
    });

    const payload = {
      payment_id: 987654,
      payment_status: "finished",
      price_amount: 100,
      price_currency: "usd",
      order_id: "BX-ORDER-1"
    };

    const canonical = JSON.stringify(sortObject(payload));
    const validSig = crypto
      .createHmac("sha512", secret)
      .update(canonical, "utf8")
      .digest("hex");

    assert.equal(engine.verifySignature(payload, validSig), true);
    assert.equal(
      engine.verifySignature({ ...payload, price_amount: 999 }, validSig),
      false
    );
    assert.equal(engine.verifySignature(payload, "invalid_signature"), false);
  });
});
