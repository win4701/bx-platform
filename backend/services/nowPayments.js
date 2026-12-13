
"use strict";

const axios = require("axios");
const crypto = require("crypto");

const BASE_URL =
  process.env.NOWPAY_BASE_URL ||
  "https://api.nowpayments.io/v1";

const DEFAULT_CURRENCIES = [
  "USDT", "USDC", "BTC", "ETH", "BNB",
  "ZEC", "AVAX", "TON", "SOL", "LTC"
];

const CURRENCY_PATTERN = /^[A-Z0-9_-]{2,24}$/;
const ORDER_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

function createError(code, status = 400) {
  const error = new Error(code);
  error.code = code;
  error.status = status;
  return error;
}

/* =========================================================
   DECIMAL VALIDATION
========================================================= */

function validateAmount(value, maxDecimals = 18) {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    throw createError("invalid_amount");
  }

  const amount = String(value).trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)) {
    throw createError("invalid_amount");
  }

  const [whole, fraction = ""] = amount.split(".");

  if (fraction.length > maxDecimals) {
    throw createError("amount_precision_exceeded");
  }

  if (/^0(?:\.0+)?$/.test(amount)) {
    throw createError("invalid_amount");
  }

  return `${whole}${fraction ? `.${fraction}` : ""}`;
}

/* =========================================================
   SIGNATURE CANONICALIZATION
========================================================= */

function sortObject(value) {
  if (Array.isArray(value)) {
    return value.map(sortObject);
  }

  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        result[key] = sortObject(value[key]);
        return result;
      }, {});
  }

  return value;
}

/* =========================================================
   NOWPAYMENTS ENGINE
========================================================= */

class NowPaymentsEngine {

  constructor(options = {}) {
    this.apiKey =
      options.apiKey ||
      process.env.NOWPAY_API_KEY ||
      null;

    this.ipnSecret =
      options.ipnSecret ||
      process.env.NOWPAY_IPN_SECRET ||
      null;

    this.baseURL = (
      options.baseURL || BASE_URL
    ).replace(/\/+$/, "");

    this.callbackURL =
      options.callbackURL ||
      process.env.NOWPAY_WEBHOOK ||
      null;

    this.timeout = Number(
      options.timeout ||
      process.env.NOWPAY_TIMEOUT_MS ||
      15000
    );

    this.retryAttempts = Math.max(
      1,
      Math.min(4, Number(options.retryAttempts || 3))
    );

    const currencies =
      options.supportedCurrencies ||
      process.env.NOWPAY_SUPPORTED_CURRENCIES?.split(",") ||
      DEFAULT_CURRENCIES;

    this.supportedCurrencies = new Set(
      currencies.map(value =>
        String(value).trim().toUpperCase()
      ).filter(Boolean)
    );

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      maxRedirects: 0,
      headers: {
        "Content-Type": "application/json"
      },
      validateStatus: status =>
        status >= 200 && status < 300
    });
  }

  /* =======================================================
     CONFIGURATION
  ======================================================= */

  requireApiKey() {
    if (!this.apiKey) {
      throw createError(
        "nowpayments_api_key_not_configured",
        503
      );
    }
  }

  validateCurrency(currency) {
    const code = String(currency || "")
      .trim()
      .toUpperCase();

    if (
      !CURRENCY_PATTERN.test(code) ||
      !this.supportedCurrencies.has(code)
    ) {
      throw createError("unsupported_currency");
    }

    return code;
  }

  validateOrderId(orderId) {
    const id = String(orderId || "").trim();

    if (!ORDER_PATTERN.test(id)) {
      throw createError("invalid_order_id");
    }

    return id;
  }

  /* =======================================================
     HTTP REQUEST
  ======================================================= */

  async request(method, path, options = {}) {
    this.requireApiKey();

    const headers = {
      "x-api-key": this.apiKey
    };

    if (options.authToken) {
      headers.Authorization =
        `Bearer ${options.authToken}`;
    }

    try {
      const response = await this.client.request({
        method,
        url: path,
        params: options.params,
        data: options.data,
        headers
      });

      return response.data;

    } catch (error) {
      const providerStatus =
        error.response?.status;

      const wrapped = createError(
        "nowpayments_request_failed",
        providerStatus >= 500 ? 502 : 400
      );

      wrapped.providerStatus =
        providerStatus || null;

      wrapped.providerCode =
        error.response?.data?.code || null;

      wrapped.providerMessage =
        typeof error.response?.data?.message === "string"
          ? error.response.data.message.slice(0, 300)
          : null;

      wrapped.retryable =
        !providerStatus ||
        providerStatus >= 500 ||
        providerStatus === 429;

      throw wrapped;
    }
  }

  /* =======================================================
     SAFE RETRY — READ OPERATIONS ONLY
  ======================================================= */

  async retryRead(operation) {
    let lastError;

    for (
      let attempt = 0;
      attempt < this.retryAttempts;
      attempt++
    ) {
      try {
        return await operation();

      } catch (error) {
        lastError = error;

        if (
          !error.retryable ||
          attempt === this.retryAttempts - 1
        ) {
          break;
        }

        await new Promise(resolve =>
          setTimeout(resolve, 300 * (attempt + 1))
        );
      }
    }

    throw lastError;
  }

  /* =======================================================
     NORMALIZE PAYMENT
  ======================================================= */

  normalizePayment(payment = {}) {
    return {
      payment_id:
        payment.payment_id == null
          ? null
          : String(payment.payment_id),

      order_id:
        payment.order_id || null,

      pay_address:
        payment.pay_address || null,

      pay_amount:
        payment.pay_amount == null
          ? null
          : String(payment.pay_amount),

      pay_currency:
        payment.pay_currency
          ? String(payment.pay_currency).toUpperCase()
          : null,

      price_amount:
        payment.price_amount == null
          ? null
          : String(payment.price_amount),

      price_currency:
        payment.price_currency
          ? String(payment.price_currency).toLowerCase()
          : null,

      outcome_amount:
        payment.outcome_amount == null
          ? null
          : String(payment.outcome_amount),

      outcome_currency:
        payment.outcome_currency
          ? String(payment.outcome_currency).toUpperCase()
          : null,

      payment_status:
        payment.payment_status ||
        payment.status ||
        null,

      invoice_url:
        payment.invoice_url || null,

      payin_hash:
        payment.payin_hash ||
        payment.tx_hash ||
        null
    };
  }

  /* =======================================================
     CREATE PAYMENT
  ======================================================= */

  async createPayment({
    userId,
    amount,
    currency,
    orderId,
    description,
    callbackUrl,
    priceCurrency = "usd"
  } = {}) {

    if (
      userId === undefined ||
      userId === null ||
      String(userId).trim() === ""
    ) {
      throw createError("invalid_user_id");
    }

    const priceAmount =
      validateAmount(amount, 2);

    const payCurrency =
      this.validateCurrency(currency);

    const externalOrderId =
      this.validateOrderId(
        orderId || `BX-${crypto.randomUUID()}`
      );

    const ipnUrl =
      callbackUrl || this.callbackURL;

    if (!ipnUrl) {
      throw createError(
        "nowpayments_callback_url_not_configured",
        503
      );
    }

    let parsedURL;

    try {
      parsedURL = new URL(ipnUrl);
    } catch {
      throw createError("invalid_callback_url");
    }

    if (
      process.env.NODE_ENV === "production" &&
      parsedURL.protocol !== "https:"
    ) {
      throw createError(
        "callback_url_must_use_https"
      );
    }

    /*
     * لا نعيد محاولة POST تلقائياً.
     * انقطاع الاتصال بعد إنشاء الدفع قد يعني أن
     * NOWPayments أنشأ العملية بالفعل.
     */

    const response = await this.request(
      "POST",
      "/payment",
      {
        data: {
          price_amount: Number(priceAmount),
          price_currency:
            String(priceCurrency).toLowerCase(),

          pay_currency:
            payCurrency.toLowerCase(),

          order_id: externalOrderId,

          order_description:
            description
              ? String(description).slice(0, 255)
              : `BLOXIO deposit for user ${userId}`,

          ipn_callback_url: ipnUrl
        }
      }
    );

    const payment =
      this.normalizePayment(response);

    if (
      !payment.payment_id ||
      !payment.pay_address
    ) {
      throw createError(
        "invalid_nowpayments_response",
        502
      );
    }

    return {
      ...payment,
      order_id: externalOrderId
    };
  }

  /* =======================================================
     GET PAYMENT
  ======================================================= */

  async getPayment(paymentId) {
    const id = String(paymentId || "").trim();

    if (!/^\d{1,30}$/.test(id)) {
      throw createError("invalid_payment_id");
    }

    const response = await this.retryRead(() =>
      this.request(
        "GET",
        `/payment/${encodeURIComponent(id)}`
      )
    );

    return this.normalizePayment(response);
  }

  /* =======================================================
     GET AVAILABLE CURRENCIES
  ======================================================= */

  async getCurrencies() {
    const response = await this.retryRead(() =>
      this.request("GET", "/currencies")
    );

    return Array.isArray(response?.currencies)
      ? response.currencies
      : [];
  }

  /* =======================================================
     ESTIMATE
  ======================================================= */

  async estimate({
    amount,
    from = "usd",
    to = "btc"
  } = {}) {

    const normalizedAmount =
      validateAmount(amount);

    if (
      !CURRENCY_PATTERN.test(String(from).toUpperCase()) ||
      !CURRENCY_PATTERN.test(String(to).toUpperCase())
    ) {
      throw createError("invalid_currency");
    }

    return this.retryRead(() =>
      this.request("GET", "/estimate", {
        params: {
          amount: normalizedAmount,
          currency_from: String(from).toLowerCase(),
          currency_to: String(to).toLowerCase()
        }
      })
    );
  }

  /* =======================================================
     VERIFY IPN SIGNATURE
  ======================================================= */

  verifySignature(payload, signature) {
    if (
      !this.ipnSecret ||
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return false;
    }

    if (
      typeof signature !== "string" ||
      !/^[a-f0-9]{128}$/i.test(signature)
    ) {
      return false;
    }

    const canonicalPayload =
      JSON.stringify(sortObject(payload));

    const expected = crypto
      .createHmac("sha512", this.ipnSecret)
      .update(canonicalPayload, "utf8")
      .digest();

    const received =
      Buffer.from(signature, "hex");

    return (
      received.length === expected.length &&
      crypto.timingSafeEqual(received, expected)
    );
  }

  /* =======================================================
     CREATE MASS PAYOUT
  ======================================================= */

  async createPayout({
    authToken,
    withdrawals,
    callbackUrl
  } = {}) {

    if (
      !authToken ||
      typeof authToken !== "string"
    ) {
      throw createError(
        "payout_auth_token_required",
        401
      );
    }

    if (
      !Array.isArray(withdrawals) ||
      withdrawals.length === 0
    ) {
      throw createError("invalid_withdrawals");
    }

    if (withdrawals.length > 1000) {
      throw createError("too_many_withdrawals");
    }

    const normalized = withdrawals.map(item => {
      if (!item || typeof item !== "object") {
        throw createError("invalid_withdrawal");
      }

      const address =
        String(item.address || "").trim();

      const currency =
        this.validateCurrency(item.currency);

      const amount =
        validateAmount(item.amount);

      if (!address || address.length > 256) {
        throw createError("invalid_payout_address");
      }

      return {
        address,
        currency: currency.toLowerCase(),
        amount
      };
    });

    /*
     * يجب أن تكون الأموال محجوزة وموافقاً عليها
     * في BLOXIO قبل استدعاء مزود الدفع.
     */

    return this.request("POST", "/payout", {
      authToken,
      data: {
        ipn_callback_url:
          callbackUrl || this.callbackURL,

        withdrawals: normalized
      }
    });
  }
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = new NowPaymentsEngine();

module.exports.NowPaymentsEngine =
  NowPaymentsEngine;

module.exports.sortObject =
  sortObject;

module.exports.validateAmount =
  validateAmount;
