/* =========================================================
   BLOXIO TRADE — Trading Terminal Controller V3.0
   public/bx/trade.js

   Responsibilities:
   - Trade UI state and event orchestration
   - Spot / Futures mode synchronization
   - Explicit Buy / Sell order execution
   - Asset-aware Spot balance calculations
   - Futures margin estimation
   - Market price and pair synchronization
   - Order book → price input
   - Chart lifecycle delegated to MARKET
   - Safe listeners, timers and destroy lifecycle

   Dependencies:
   - window.MARKET
   - window.BLOXIO_SPOT
   - window.BLOXIO_FUTURES
   - window.BXChart

   This controller does NOT own API requests or chart creation.
========================================================= */

"use strict";

(() => {
  /* =======================================================
     1. BOOT GUARD
  ======================================================= */

  const root = document.body;

  if (!root || root.dataset.page !== "trade") return;
  if (window.__BLOXIO_TRADE_TERMINAL__) return;

  window.__BLOXIO_TRADE_TERMINAL__ = true;

  const $ = (id) => document.getElementById(id);

  const $$ = (selector, parent = document) =>
    Array.from(parent.querySelectorAll(selector));

  /* =======================================================
     2. DOM REFERENCES
  ======================================================= */

  const dom = {
    pairSelect: $("tradePairSelect"),

    priceInput: $("orderPrice"),
    amountInput: $("orderAmount"),
    totalInput: $("orderTotal"),

    percentInput: $("bxTradePercent"),
    percentOutput: $("tradePercentOutput"),

    actionBuyBtn: $("actionBtn"),
    actionSellBtn: $("actionSellBtn"),

    orderTypeSel: $("bxOrderType"),
    timeInForceSel: $("bxTimeInForce"),

    leverageSel: $("bxLeverage"),
    marginModeSel: $("bxMarginMode"),
    riskBadge: $("bxRiskMode"),

    tradeBaseIcon: $("tradeBaseIcon"),
    marketPair: $("marketPair"),
    tradeTitle: $("tradeTitle"),
    tradeContractLabel: $("tradeContractLabel"),
    tradeMarkPrice: $("tradeMarkPrice"),
    tradeRequiredMargin: $("tradeRequiredMargin"),
    tradeAvailable: $("bxTradeAvailable"),

    modeControls: $(".trade-mode-controls"),

    chartPanel: $("tradeChartPanel"),
    chartContainer: $("marketChart"),

    recentPanel: $("tradeRecentPanel"),
    infoPanel: $("tradeInfoPanel"),

    buyTab: $("buyTab"),
    sellTab: $("sellTab"),

    bboButton: $("tradeBboBtn"),

    fundingRate: $("tradeFundingRate"),
    openInterest: $("tradeOpenInterest"),
  };

  /* =======================================================
     3. STATE
  ======================================================= */

  const state = {
    initialized: false,
    destroyed: false,

    side: "buy",
    mode: "futures",

    isSubmitting: false,
    isChangingLeverage: false,
    isChangingMarginMode: false,

    priceManuallyEdited: false,

    lastMarketPrice: 0,
    lastMarketPair: null,

    spotBalance: null,
    futuresBalance: null,

    listeners: [],
    timers: new Set(),
    observer: null,

    lastOrderResult: null,
  };

  /* =======================================================
     4. CONSTANTS
  ======================================================= */

  const CONFIG = {
    defaultPair: "BTC_USDT",

    defaultMode: "futures",
    defaultSide: "buy",

    defaultOrderType: "limit",
    defaultTimeInForce: "GTC",

    minLeverage: 1,
    maxLeverage: 125,

    maxPercent: 100,

    amountPrecision: 8,
    totalPrecision: 8,

    chartResizeDelay: 100,

    validSides: ["buy", "sell"],
    validModes: ["spot", "futures"],
    validOrderTypes: ["limit", "market"],

    spotTimeInForce: ["GTC", "IOC", "FOK"],
    futuresTimeInForce: ["GTC", "IOC", "FOK", "PostOnly"],
  };

  /* =======================================================
     5. GENERAL HELPERS
  ======================================================= */

  function number(value) {
    if (value === null || value === undefined || value === "") {
      return 0;
    }

    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : 0;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, number(value)));
  }

  function formatNumber(value, digits = 8) {
    const parsed = number(value);

    return parsed.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    });
  }

  function formatInputNumber(value, digits = 8) {
    const parsed = number(value);

    if (!Number.isFinite(parsed) || parsed <= 0) return "";

    return parsed
      .toFixed(digits)
      .replace(/\.?0+$/, "");
  }

  function setText(element, value) {
    if (element) {
      element.textContent = String(value ?? "");
    }
  }

  function notify(message, type = "info") {
    if (window.MARKET?.notify) {
      window.MARKET.notify(message, type);
      return;
    }

    const status = $("marketStatus");

    if (status) {
      status.textContent = message;
      status.dataset.type = type;
      status.hidden = false;
    }

    if (type === "error") {
      console.error("[BLOXIO TRADE]", message);
    } else {
      console.log("[BLOXIO TRADE]", message);
    }
  }

  function dispatch(name, detail = {}) {
    document.dispatchEvent(
      new CustomEvent(name, { detail })
    );
  }

  function safeCall(callback, ...args) {
    if (typeof callback !== "function") return undefined;

    try {
      return callback(...args);
    } catch (error) {
      console.error("[BLOXIO TRADE] Callback error:", error);
      return undefined;
    }
  }

  /* =======================================================
     6. PAIR HELPERS
  ======================================================= */

  function getPair() {
    const raw =
      window.MARKET?.pair ||
      dom.pairSelect?.value ||
      CONFIG.defaultPair;

    const full = String(raw).trim();

    const parts = full.split(/[_/:-]/);

    return {
      base: parts[0] || "BTC",
      quote: parts[1] || "USDT",
      full,
    };
  }

  function getPairAsset(side = state.side) {
    const pair = getPair();

    if (state.mode === "spot") {
      return side === "buy" ? pair.quote : pair.base;
    }

    return "USDT";
  }

  function getMarketPrice() {
    const candidates = [
      window.MARKET?.price,
      state.lastMarketPrice,
    ];

    for (const candidate of candidates) {
      const price = number(candidate);

      if (price > 0) return price;
    }

    return 0;
  }

  function getCurrentPrice() {
    const inputPrice = number(dom.priceInput?.value);

    if (inputPrice > 0) return inputPrice;

    return getMarketPrice();
  }

  function getIconPath(pairValue) {
    const base = String(pairValue || "")
      .split(/[_/:-]/)[0]
      .toLowerCase();

    return `/assets/images/coins/${base}.png`;
  }

  /* =======================================================
     7. ENGINE HELPERS
  ======================================================= */

  function getEngine() {
    return state.mode === "spot"
      ? window.BLOXIO_SPOT
      : window.BLOXIO_FUTURES;
  }

  function isEngineReady() {
    return typeof getEngine()?.submitOrder === "function";
  }

  function isAuthenticated() {
    if (window.AUTH?.state?.authenticated === true) {
      return true;
    }

    try {
      return Boolean(
        window.API?.token?.() ||
        localStorage.getItem("accessToken") ||
        localStorage.getItem("token")
      );
    } catch {
      return false;
    }
  }

  function requireAuthentication() {
    if (isAuthenticated()) return true;

    notify("Login required to place an order", "warning");

    if (typeof window.AUTH?.openAuth === "function") {
      window.AUTH.openAuth("login");
    } else if (typeof window.AUTH?.showAuth === "function") {
      window.AUTH.showAuth("login");
    } else {
      $("headerLoginBtn")?.click();
    }

    return false;
  }

  /* =======================================================
     8. EVENT MANAGEMENT
  ======================================================= */

  function on(element, eventName, handler, options) {
    if (!element || typeof handler !== "function") return;

    element.addEventListener(eventName, handler, options);

    state.listeners.push({
      element,
      eventName,
      handler,
      options,
    });
  }

  function onDocument(eventName, handler) {
    on(document, eventName, handler);
  }

  function addTimer(callback, delay) {
    const timer = setTimeout(() => {
      state.timers.delete(timer);

      if (!state.destroyed) {
        callback();
      }
    }, delay);

    state.timers.add(timer);

    return timer;
  }

  function removeAllListeners() {
    state.listeners.forEach((item) => {
      item.element.removeEventListener(
        item.eventName,
        item.handler,
        item.options
      );
    });

    state.listeners = [];
  }

  function removeAllTimers() {
    state.timers.forEach((timer) => {
      clearTimeout(timer);
      clearInterval(timer);
    });

    state.timers.clear();
  }

  /* =======================================================
     9. SPOT BALANCE RESOLUTION
  ======================================================= */

  function getSpotAvailableBalance(asset) {
    const engine = window.BLOXIO_SPOT;
    const data = state.spotBalance ?? engine?.balance;

    if (!data || !asset) return 0;

    const wanted = String(asset).toUpperCase();

    /*
      Array response:
      [{ asset: "BTC", available: 1.2 }]
    */

    if (Array.isArray(data)) {
      const item = data.find((entry) => {
        const symbol = String(
          entry?.asset ?? entry?.currency ?? ""
        ).toUpperCase();

        return symbol === wanted;
      });

      if (!item) return 0;

      return number(
        item.available ??
        item.free ??
        item.balance
      );
    }

    if (typeof data !== "object") return 0;

    /*
      Direct asset object:
      { asset: "BTC", available: 1.2 }
    */

    const directAsset = String(
      data.asset ?? data.currency ?? ""
    ).toUpperCase();

    if (directAsset === wanted) {
      return number(
        data.available ??
        data.free ??
        data.balance
      );
    }

    /*
      Asset-keyed response:
      { BTC: { available: 1.2 } }
    */

    const assetEntry = data[wanted];

    if (assetEntry && typeof assetEntry === "object") {
      return number(
        assetEntry.available ??
        assetEntry.free ??
        assetEntry.balance
      );
    }

    if (typeof assetEntry === "number") {
      return number(assetEntry);
    }

    /*
      Do not use an aggregate balance for a specific asset.
      Unknown balance structures must not produce fake
      available funds.
    */

    if (typeof engine?.getAvailableBalance === "function") {
      const hasAssetIdentity =
        Boolean(data.asset || data.currency);

      if (hasAssetIdentity) {
        return number(
          engine.getAvailableBalance(data, wanted)
        );
      }
    }

    return 0;
  }

  /* =======================================================
     10. FUTURES BALANCE RESOLUTION
  ======================================================= */

  function getFuturesAvailableBalance() {
    const engine = window.BLOXIO_FUTURES;
    const data = state.futuresBalance ?? engine?.balance;

    if (!data) return 0;

    if (typeof engine?.getAvailableBalance === "function") {
      return number(engine.getAvailableBalance(data));
    }

    if (typeof data !== "object") return 0;

    return number(
      data.availableMargin ??
      data.available ??
      data.availableBalance ??
      data.free ??
      data.balance
    );
  }

  function getAvailableBalance() {
    if (state.mode === "futures") {
      return getFuturesAvailableBalance();
    }

    const asset = getPairAsset(state.side);

    return getSpotAvailableBalance(asset);
  }

  function updateAvailableBalanceUI() {
    if (!dom.tradeAvailable) return;

    const amount = getAvailableBalance();
    const asset = getPairAsset(state.side);

    dom.tradeAvailable.textContent =
      amount > 0
        ? `${formatNumber(amount, 8)} ${asset}`
        : `— ${asset}`;
  }

  /* =======================================================
     11. ORDER TOTAL
  ======================================================= */

  function syncTotal() {
    if (!dom.totalInput) return;

    const price = getCurrentPrice();
    const amount = number(dom.amountInput?.value);

    if (price > 0 && amount > 0) {
      dom.totalInput.value = formatInputNumber(
        price * amount,
        CONFIG.totalPrecision
      );
    } else {
      dom.totalInput.value = "";
    }
  }

  /* =======================================================
     12. FUTURES REQUIRED MARGIN
  ======================================================= */

  function calculateRequiredMargin() {
    if (state.mode !== "futures") return 0;

    const amount = number(dom.amountInput?.value);
    const price = getCurrentPrice();

    const leverage = clamp(
      dom.leverageSel?.value || 1,
      CONFIG.minLeverage,
      CONFIG.maxLeverage
    );

    if (amount <= 0 || price <= 0 || leverage <= 0) {
      return 0;
    }

    return (amount * price) / leverage;
  }

  function updateRequiredMargin() {
    if (!dom.tradeRequiredMargin) return;

    if (state.mode !== "futures") {
      dom.tradeRequiredMargin.textContent = "—";
      return;
    }

    const margin = calculateRequiredMargin();

    dom.tradeRequiredMargin.textContent =
      margin > 0
        ? `${formatNumber(margin, 4)} USDT`
        : "—";
  }

  /* =======================================================
     13. AMOUNT PERCENTAGE
  ======================================================= */

  function applyPercentToAmount(percent) {
    const pct = clamp(
      percent,
      0,
      CONFIG.maxPercent
    );

    if (!dom.amountInput) return;

    /*
      Zero percent must clear the previous amount.
    */

    if (pct === 0) {
      dom.amountInput.value = "";

      syncTotal();
      updateRequiredMargin();

      return;
    }

    const available = getAvailableBalance();
    const price = getCurrentPrice();

    if (available <= 0 || price <= 0) {
      dom.amountInput.value = "";

      syncTotal();
      updateRequiredMargin();

      return;
    }

    let amount = 0;

    if (state.mode === "spot") {
      if (state.side === "buy") {
        /*
          Buy:
          Quote balance / market price = Base quantity.
        */

        amount = (available * (pct / 100)) / price;
      } else {
        /*
          Sell:
          Base balance is already the quantity.
        */

        amount = available * (pct / 100);
      }
    } else {
      /*
        Futures:
        Available margin × leverage / price.
      */

      const leverage = Math.max(
        CONFIG.minLeverage,
        number(dom.leverageSel?.value) || 1
      );

      amount =
        (available * (pct / 100) * leverage) / price;
    }

    dom.amountInput.value = formatInputNumber(
      amount,
      CONFIG.amountPrecision
    );

    syncTotal();
    updateRequiredMargin();
  }

  function resetPercent() {
    if (dom.percentInput) {
      dom.percentInput.value = "0";
      dom.percentInput.style.setProperty(
        "--trade-progress",
        "0%"
      );
    }

    setText(dom.percentOutput, "0%");
  }

  function updatePercentUI(value) {
    const pct = clamp(value, 0, 100);

    setText(dom.percentOutput, `${pct}%`);

    if (dom.percentInput) {
      dom.percentInput.style.setProperty(
        "--trade-progress",
        `${pct}%`
      );
    }
  }

  /* =======================================================
     14. PAIR UI SYNCHRONIZATION
  ======================================================= */

  function syncPairUI() {
    const pair = getPair();

    if (dom.tradeBaseIcon) {
      dom.tradeBaseIcon.hidden = false;
      dom.tradeBaseIcon.src = getIconPath(pair.full);
      dom.tradeBaseIcon.alt = pair.base;

      dom.tradeBaseIcon.onerror = () => {
        dom.tradeBaseIcon.hidden = true;
      };
    }

    const symbols = {
      bxBaseSymbol: pair.base,
      tradeQuantityUnit: pair.base,
      bxQuoteSymbol: pair.quote,
      bxTotalSymbol: pair.quote,
      tradeTotalUnit: pair.quote,
    };

    Object.entries(symbols).forEach(([id, value]) => {
      setText($(id), value);
    });

    setText(
      dom.marketPair,
      `${pair.base}/${pair.quote}`
    );

    setText(
      dom.tradeTitle,
      `${pair.base}${pair.quote} ${
        state.mode === "futures" ? "Perpetual" : "Spot"
      }`
    );

    setText(
      dom.tradeContractLabel,
      state.mode === "futures" ? "Perpetual" : "Spot"
    );

    if (dom.pairSelect && dom.pairSelect.value !== pair.full) {
      const exists = Array.from(
        dom.pairSelect.options || []
      ).some((option) => option.value === pair.full);

      if (exists) {
        dom.pairSelect.value = pair.full;
      }
    }

    updateAvailableBalanceUI();
    syncTotal();
    updateRequiredMargin();
  }

  /* =======================================================
     15. SIDE MANAGEMENT
  ======================================================= */

  function setSide(side) {
    if (!CONFIG.validSides.includes(side)) return;

    state.side = side;

    const isBuy = side === "buy";

    dom.buyTab?.classList.toggle("buy-active", isBuy);
    dom.sellTab?.classList.toggle("sell-active", !isBuy);

    dom.buyTab?.classList.toggle("active", isBuy);
    dom.sellTab?.classList.toggle("active", !isBuy);

    dom.buyTab?.setAttribute(
      "aria-selected",
      String(isBuy)
    );

    dom.sellTab?.setAttribute(
      "aria-selected",
      String(!isBuy)
    );

    dom.actionBuyBtn?.classList.toggle(
      "is-buy",
      isBuy
    );

    dom.actionBuyBtn?.classList.toggle(
      "is-sell",
      !isBuy
    );

    updateAvailableBalanceUI();

    /*
      Percentage amount depends on the selected side:
      Spot Buy uses Quote; Spot Sell uses Base.
    */

    const pct = number(dom.percentInput?.value);

    if (pct > 0) {
      applyPercentToAmount(pct);
    }
  }

  /* =======================================================
     16. MODE MANAGEMENT
  ======================================================= */

  function setMode(mode, options = {}) {
    if (!CONFIG.validModes.includes(mode)) return;

    const changed = state.mode !== mode;

    state.mode = mode;

    const postOnlyOption = $("bxTimeInForceWrapper")?.querySelector('[data-value="PostOnly"]');
    if (postOnlyOption) postOnlyOption.hidden = mode === "spot";

    if (mode === "spot" && dom.timeInForceSel?.value === "PostOnly") {
      syncCustomSelectValue("bxTimeInForceWrapper", "GTC", "GTC");
    }

    $$("[data-bx-trade-mode]").forEach((button) => {
      const active = button.dataset.bxTradeMode === mode;

      button.classList.toggle("active", active);

      button.setAttribute(
        "aria-pressed",
        String(active)
      );
    });

    $$("[data-bx-market-mode]").forEach((button) => {
      const active = button.dataset.bxMarketMode === mode;

      button.classList.toggle("active", active);

      button.setAttribute(
        "aria-pressed",
        String(active)
      );
    });

    if (window.MARKET) {
      window.MARKET.marketMode = mode;

      safeCall(window.MARKET.renderBloxioPairs?.bind(window.MARKET));
    }

    if (dom.modeControls) {
      dom.modeControls.hidden = mode === "spot";
    }

    if (changed && !options.preserveInputs) {
      if (dom.amountInput) {
        dom.amountInput.value = "";
      }

      resetPercent();
    }

    syncPairUI();
    updateRequiredMargin();
    updateAvailableBalanceUI();
    refreshActionButtons();

    dispatch("bloxio:trade-mode-changed", {
      mode,
    });
  }

  /* =======================================================
     17. BUTTON STATES
  ======================================================= */

  function refreshActionButtons() {
    const ready = isEngineReady();

    const disabled =
      !ready ||
      state.isSubmitting ||
      state.destroyed;

    const buttons = [
      dom.actionBuyBtn,
      dom.actionSellBtn,
    ];

    buttons.forEach((button) => {
      if (!button) return;

      button.disabled = disabled;

      button.setAttribute(
        "aria-disabled",
        String(disabled)
      );

      button.setAttribute(
        "aria-busy",
        String(state.isSubmitting)
      );

      button.title = ready
        ? ""
        : `${state.mode} execution engine is not ready`;
    });
  }

  /* =======================================================
     18. ORDER VALIDATION
  ======================================================= */

  function validateOrder(side) {
    if (!CONFIG.validSides.includes(side)) {
      throw new Error("Invalid order side");
    }

    const pair = getPair();

    if (!pair.full) {
      throw new Error("Select a trading pair");
    }

    const type =
      dom.orderTypeSel?.value ||
      CONFIG.defaultOrderType;

    if (!CONFIG.validOrderTypes.includes(type)) {
      throw new Error("Invalid order type");
    }

    const amount = number(dom.amountInput?.value);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Enter a valid order amount");
    }

    const price = number(dom.priceInput?.value);

    if (type === "limit" && price <= 0) {
      throw new Error("Enter a valid limit price");
    }

    const timeInForce =
      dom.timeInForceSel?.value ||
      CONFIG.defaultTimeInForce;

    const allowedTIF =
      state.mode === "spot"
        ? CONFIG.spotTimeInForce
        : CONFIG.futuresTimeInForce;

    if (!allowedTIF.includes(timeInForce)) {
      throw new Error("Invalid time in force for this market");
    }

    if (type === "market" && timeInForce === "PostOnly") {
      throw new Error("PostOnly is not valid for market orders");
    }

    const leverage = number(dom.leverageSel?.value);

    if (
      state.mode === "futures" &&
      (
        leverage < CONFIG.minLeverage ||
        leverage > CONFIG.maxLeverage
      )
    ) {
      throw new Error("Invalid leverage");
    }

    const marginMode =
      String(dom.marginModeSel?.value || "isolated")
        .toLowerCase();

    if (
      state.mode === "futures" &&
      !["isolated", "cross"].includes(marginMode)
    ) {
      throw new Error("Invalid margin mode");
    }

    return {
      pair: pair.full,
      side,
      type,
      amount,
      price: type === "limit" ? price : getMarketPrice(),
      timeInForce,
      leverage:
        state.mode === "futures" ? leverage : undefined,
      marginMode:
        state.mode === "futures" ? marginMode : undefined,
    };
  }

  /* =======================================================
     19. ORDER SUBMISSION
  ======================================================= */

  async function submitOrder(side) {
    if (state.isSubmitting) return;

    const engine = getEngine();

    if (typeof engine?.submitOrder !== "function") {
      refreshActionButtons();
      notify("Trading engine is not ready", "error");
      return;
    }

    if (!requireAuthentication()) return;

    let order;

    try {
      order = validateOrder(side);
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    state.isSubmitting = true;
    refreshActionButtons();

    const payload = {
      pair: order.pair,
      side: order.side,
      type: order.type,
      amount: order.amount,
      timeInForce: order.timeInForce,
    };

    if (order.type === "limit") {
      payload.price = order.price;
    }

    if (state.mode === "futures") {
      payload.leverage = order.leverage;
      payload.marginMode = order.marginMode;
    }

    try {
      const result = await engine.submitOrder(payload);

      state.lastOrderResult = result || null;

      if (result?.ok === true) {
        if (dom.amountInput) {
          dom.amountInput.value = "";
        }

        resetPercent();
        syncTotal();
        updateRequiredMargin();

        notify(
          `${state.mode === "spot" ? "Spot" : "Futures"} ${side} order submitted`,
          "success"
        );

        dispatch("bloxio:trade-order-submitted", {
          mode: state.mode,
          side,
          payload,
          result,
        });

        return result;
      }

      const message =
        result?.error ||
        "Order submission failed";

      notify(message, "error");

      return result;
    } catch (error) {
      console.error(
        "[BLOXIO TRADE] Order submission failed:",
        error
      );

      notify(
        error?.message || "Order submission failed",
        "error"
      );

      return {
        ok: false,
        error: error?.message || "ORDER_FAILED",
      };
    } finally {
      state.isSubmitting = false;
      refreshActionButtons();
      updateAvailableBalanceUI();
    }
  }

  /* =======================================================
     20. ORDER BOOK → PRICE INPUT
  ======================================================= */

  function bindOrderBookClicks() {
    onDocument("click", (event) => {
      const target = event.target;

      if (!(target instanceof Element)) return;

      const row = target.closest(".orderbook-row");

      if (!row) return;

      const priceElement = row.querySelector(
        ".orderbook-price"
      );

      if (!priceElement || !dom.priceInput) return;

      const rawPrice = priceElement.textContent
        .replace(/,/g, "")
        .trim();

      const price = number(rawPrice);

      if (price <= 0) return;

      dom.priceInput.value = formatInputNumber(price);

      state.priceManuallyEdited = true;

      syncTotal();
      updateRequiredMargin();
    });
  }

  /* =======================================================
     21. MARKET PRICE EVENTS
  ======================================================= */

  function handleMarketPrice(event) {
    const price = number(event.detail?.price);

    if (price <= 0) return;

    state.lastMarketPrice = price;

    setText(
      dom.tradeMarkPrice,
      formatNumber(price, 8)
    );

    const orderType = dom.orderTypeSel?.value;
    const isMarketOrder = orderType === "market";

    const isEmpty = !dom.priceInput?.value;

    /*
      Do not overwrite manual input for a limit order.
      Market orders may use the latest market price.
    */

    if (
      dom.priceInput &&
      (
        isMarketOrder ||
        !state.priceManuallyEdited ||
        isEmpty
      )
    ) {
      dom.priceInput.value = formatInputNumber(price);
    }

    syncTotal();
    updateRequiredMargin();
  }

  function handleMarketPairChanged(event) {
    const nextPair = event.detail?.pair;

    if (!nextPair) return;

    state.lastMarketPair = nextPair;
    state.priceManuallyEdited = false;

    if (dom.amountInput) {
      dom.amountInput.value = "";
    }

    resetPercent();

    syncPairUI();
    updateAvailableBalanceUI();
  }

  /* =======================================================
     22. ORDER TYPE
  ======================================================= */

  function handleOrderTypeChange() {
    const isMarket =
      dom.orderTypeSel?.value === "market";

    if (dom.priceInput) {
      dom.priceInput.disabled = isMarket;

      if (isMarket) {
        const marketPrice = getMarketPrice();

        if (marketPrice > 0) {
          dom.priceInput.value =
            formatInputNumber(marketPrice);
        }

        state.priceManuallyEdited = false;
      }
    }

    syncTotal();
    updateRequiredMargin();
  }

  function syncCustomSelectValue(wrapperId, value, label) {
    const wrapper = $(wrapperId);
    const input = wrapper?.querySelector('input[type="hidden"]');
    const display = wrapper?.querySelector(".custom-select-value");
    if (!wrapper || !input || !display) return;

    input.value = String(value);
    display.textContent = label ?? String(value);
    wrapper.querySelectorAll(".custom-select-option").forEach((option) => {
      option.setAttribute("aria-selected", String(option.dataset.value === String(value)));
    });
  }

  /* =======================================================
     23. LEVERAGE
  ======================================================= */

  async function handleLeverageChange() {
    updateRequiredMargin();

    const leverage = number(dom.leverageSel?.value);

    if (
      leverage < CONFIG.minLeverage ||
      leverage > CONFIG.maxLeverage
    ) {
      notify("Invalid leverage value", "error");
      const previous = number(window.BLOXIO_FUTURES?.leverage) || 1;
      syncCustomSelectValue("bxLeverageWrapper", previous, `${previous}x`);
      updateRequiredMargin();
      return;
    }

    const pct = number(dom.percentInput?.value);

    if (pct > 0) {
      applyPercentToAmount(pct);
    }

    if (state.mode !== "futures") return;

    const engine = window.BLOXIO_FUTURES;

    if (typeof engine?.setLeverage !== "function") {
      const previous = number(engine?.leverage) || 1;
      syncCustomSelectValue("bxLeverageWrapper", previous, `${previous}x`);
      updateRequiredMargin();
      return;
    }

    if (state.isChangingLeverage) return;

    state.isChangingLeverage = true;

    try {
      const result = await engine.setLeverage(leverage);

      if (result?.ok !== true) {
        notify(result?.error || "Unable to update leverage", "error");
        const previous = number(engine.leverage) || 1;
        syncCustomSelectValue("bxLeverageWrapper", previous, `${previous}x`);
        updateRequiredMargin();
        if (pct > 0) applyPercentToAmount(pct);
      }
    } catch (error) {
      notify(error?.message || "Unable to update leverage", "error");
      const previous = number(engine.leverage) || 1;
      syncCustomSelectValue("bxLeverageWrapper", previous, `${previous}x`);
      updateRequiredMargin();
      if (pct > 0) applyPercentToAmount(pct);
    } finally {
      state.isChangingLeverage = false;
    }
  }

  /* =======================================================
     24. MARGIN MODE
  ======================================================= */

  async function handleMarginModeChange() {
    if (state.mode !== "futures") return;

    const mode = String(
      dom.marginModeSel?.value || "isolated"
    ).toLowerCase();

    if (!["isolated", "cross"].includes(mode)) {
      notify("Invalid margin mode", "error");
      const previous = window.BLOXIO_FUTURES?.marginMode || "isolated";
      syncCustomSelectValue("bxMarginModeWrapper", previous, previous === "cross" ? "Cross" : "Isolated");
      return;
    }

    setText(
      dom.riskBadge,
      mode === "cross" ? "Cross" : "Isolated"
    );

    const engine = window.BLOXIO_FUTURES;

    if (typeof engine?.setMarginMode !== "function") {
      const previous = engine?.marginMode || "isolated";
      syncCustomSelectValue("bxMarginModeWrapper", previous, previous === "cross" ? "Cross" : "Isolated");
      setText(dom.riskBadge, previous === "cross" ? "Cross" : "Isolated");
      return;
    }

    if (state.isChangingMarginMode) return;

    state.isChangingMarginMode = true;

    try {
      const result = await engine.setMarginMode(mode);

      if (result?.ok !== true) {
        notify(result?.error || "Unable to update margin mode", "error");
        const previous = engine.marginMode || "isolated";
        syncCustomSelectValue("bxMarginModeWrapper", previous, previous === "cross" ? "Cross" : "Isolated");
        setText(dom.riskBadge, previous === "cross" ? "Cross" : "Isolated");
      }
    } catch (error) {
      notify(error?.message || "Unable to update margin mode", "error");
      const previous = engine.marginMode || "isolated";
      syncCustomSelectValue("bxMarginModeWrapper", previous, previous === "cross" ? "Cross" : "Isolated");
      setText(dom.riskBadge, previous === "cross" ? "Cross" : "Isolated");
    } finally {
      state.isChangingMarginMode = false;
    }
  }

  /* =======================================================
     25. BALANCE EVENTS
  ======================================================= */

  function handleSpotBalance(event) {
    const balance = event.detail?.balance;

    if (!balance) return;

    state.spotBalance = balance;

    updateAvailableBalanceUI();

    const pct = number(dom.percentInput?.value);

    if (pct > 0) {
      applyPercentToAmount(pct);
    }
  }

  function handleFuturesBalance(event) {
    const balance = event.detail?.balance;

    if (!balance) return;

    state.futuresBalance = balance;

    updateAvailableBalanceUI();

    const pct = number(dom.percentInput?.value);

    if (pct > 0) {
      applyPercentToAmount(pct);
    }
  }

  /* =======================================================
     26. FUTURES MARKET INFORMATION
  ======================================================= */

  function handleFunding(event) {
    const funding = event.detail?.funding;

    if (!funding) return;

    const rate = number(
      funding.rate ?? funding.fundingRate
    );

    setText(
      dom.fundingRate,
      rate !== 0
        ? `${(rate * 100).toFixed(4)}%`
        : "—"
    );
  }

  function handleOpenInterest(event) {
    const interest = number(
      event.detail?.openInterest
    );

    setText(
      dom.openInterest,
      interest > 0
        ? formatNumber(interest, 2)
        : "—"
    );
  }

  /* =======================================================
     27. CHART LIFECYCLE
  ======================================================= */

  function ensureChart() {
    if (!dom.chartPanel) return;

    if (dom.chartPanel.hasAttribute("hidden")) {
      return;
    }

    if (!window.MARKET) return;

    if (window.MARKET.chartReady) {
      safeCall(window.BXChart?.resize?.bind(window.BXChart));
      return;
    }

    safeCall(
      window.MARKET.initChart?.bind(window.MARKET)
    );

    addTimer(() => {
      safeCall(
        window.BXChart?.resize?.bind(window.BXChart)
      );
    }, CONFIG.chartResizeDelay);
  }

  function bindChartResize() {
    if (
      !dom.chartPanel ||
      typeof ResizeObserver === "undefined"
    ) {
      return;
    }

    state.observer = new ResizeObserver(() => {
      if (
        !state.destroyed &&
        !dom.chartPanel.hasAttribute("hidden")
      ) {
        safeCall(
          window.BXChart?.resize?.bind(window.BXChart)
        );
      }
    });

    state.observer.observe(dom.chartPanel);
  }

  /* =======================================================
     28. VIEW TABS
  ======================================================= */

  function bindViewTabs() {
    $$("[data-trade-view]").forEach((button) => {
      on(button, "click", () => {
        const isChart =
          button.dataset.tradeView === "chart";

        $$("[data-trade-view]").forEach((item) => {
          const active = item === button;

          item.classList.toggle("active", active);

          item.setAttribute(
            "aria-pressed",
            String(active)
          );
        });

        dom.chartPanel?.toggleAttribute(
          "hidden",
          !isChart
        );

        dom.recentPanel?.toggleAttribute(
          "hidden",
          isChart
        );

        if (isChart) ensureChart();
      });
    });
  }

  /* =======================================================
     29. CONTENT TABS
  ======================================================= */

  function bindContentTabs() {
    $$("[data-trade-content]").forEach((button) => {
      on(button, "click", () => {
        const tab = button.dataset.tradeContent;

        $$("[data-trade-content]").forEach((item) => {
          const active = item === button;

          item.classList.toggle("active", active);

          item.setAttribute(
            "aria-selected",
            String(active)
          );
        });

        dom.recentPanel?.toggleAttribute(
          "hidden",
          tab !== "recent"
        );

        dom.chartPanel?.toggleAttribute(
          "hidden",
          tab !== "chart"
        );

        dom.infoPanel?.toggleAttribute(
          "hidden",
          tab !== "info"
        );

        if (tab === "chart") ensureChart();
      });
    });
  }

  /* =======================================================
     30. TIMEFRAME
  ======================================================= */

  function bindTimeframes() {
    $$("[data-tf], .chart-time").forEach((button) => {
      on(button, "click", () => {
        const timeframe =
          button.dataset.tf ||
          button.dataset.timeframe ||
          button.textContent.trim().toLowerCase();

        if (!timeframe) return;

        if (typeof window.MARKET?.setTimeframe === "function") {
          window.MARKET.setTimeframe(timeframe);
        }
      });
    });
  }

  /* =======================================================
     31. PAIR SELECT
  ======================================================= */

  function handlePairSelect() {
    const pair = dom.pairSelect?.value;

    if (!pair) return;

    state.priceManuallyEdited = false;

    if (typeof window.MARKET?.connectPair === "function") {
      window.MARKET.connectPair(pair);
    } else {
      syncPairUI();
    }
  }

  /* =======================================================
     32. EVENT BINDINGS
  ======================================================= */

  function bindSideTabs() {
    on(dom.buyTab, "click", () => setSide("buy"));
    on(dom.sellTab, "click", () => setSide("sell"));
  }

  function bindInputs() {
    on(dom.priceInput, "input", () => {
      state.priceManuallyEdited = true;

      syncTotal();
      updateRequiredMargin();
    });

    on(dom.amountInput, "input", () => {
      syncTotal();
      updateRequiredMargin();
    });

    on(dom.percentInput, "input", () => {
      const pct = clamp(
        dom.percentInput.value,
        0,
        100
      );

      updatePercentUI(pct);
      applyPercentToAmount(pct);
    });
  }

  function bindBBO() {
    on(dom.bboButton, "click", () => {
      const price = getMarketPrice();

      if (price <= 0 || !dom.priceInput) return;

      dom.priceInput.value = formatInputNumber(price);

      state.priceManuallyEdited = false;

      syncTotal();
      updateRequiredMargin();
    });
  }

  function bindOrderControls() {
    on(
      dom.orderTypeSel,
      "change",
      handleOrderTypeChange
    );

    on(
      dom.pairSelect,
      "change",
      handlePairSelect
    );

    on(
      dom.leverageSel,
      "change",
      handleLeverageChange
    );

    on(
      dom.marginModeSel,
      "change",
      handleMarginModeChange
    );

    /*
      Important:
      Buy button always submits BUY.
      Sell button always submits SELL.
      The active side tab cannot change their meaning.
    */

    on(
      dom.actionBuyBtn,
      "click",
      () => submitOrder("buy")
    );

    on(
      dom.actionSellBtn,
      "click",
      () => submitOrder("sell")
    );
  }

  function bindModeTabs() {
    $$("[data-bx-trade-mode]").forEach((button) => {
      on(button, "click", () => {
        const mode = button.dataset.bxTradeMode;

        if (CONFIG.validModes.includes(mode)) {
          setMode(mode);
        }
      });
    });
  }

  function bindExternalEvents() {
    onDocument(
      "bloxio:market-price",
      handleMarketPrice
    );

    onDocument(
      "bloxio:market-pair-changed",
      handleMarketPairChanged
    );

    onDocument(
      "bloxio:spot-balance",
      handleSpotBalance
    );

    onDocument(
      "bloxio:futures-balance",
      handleFuturesBalance
    );

    onDocument(
      "bloxio:futures-funding",
      handleFunding
    );

    onDocument(
      "bloxio:futures-open-interest",
      handleOpenInterest
    );

    onDocument(
      "bloxio:spot-ready",
      refreshActionButtons
    );

    onDocument(
      "bloxio:futures-ready",
      refreshActionButtons
    );

    onDocument(
      "bloxio:auth-changed",
      refreshActionButtons
    );
  }

  /* =======================================================
     33. INITIAL TIMEFRAME STATE
  ======================================================= */

  function syncTimeframeUI() {
    const activeTimeframe =
      window.MARKET?.timeframe || "1m";

    $$("[data-tf], .chart-time").forEach((button) => {
      const timeframe =
        button.dataset.tf ||
        button.dataset.timeframe ||
        button.textContent.trim().toLowerCase();

      button.classList.toggle(
        "active",
        timeframe === activeTimeframe
      );
    });
  }

  /* =======================================================
     34. INITIAL PRICE
  ======================================================= */

  function syncInitialPrice() {
    const price = getMarketPrice();

    if (price <= 0) return;

    setText(
      dom.tradeMarkPrice,
      formatNumber(price, 8)
    );

    if (
      dom.priceInput &&
      !state.priceManuallyEdited &&
      !dom.priceInput.value
    ) {
      dom.priceInput.value = formatInputNumber(price);
    }

    syncTotal();
    updateRequiredMargin();
  }

  /* =======================================================
     35. INITIALIZATION
  ======================================================= */

  function bindAll() {
    bindSideTabs();
    bindInputs();
    bindBBO();
    bindOrderControls();
    bindModeTabs();

    bindOrderBookClicks();

    bindExternalEvents();

    bindViewTabs();
    bindContentTabs();
    bindTimeframes();

    bindChartResize();
  }

  function init() {
    if (state.initialized || state.destroyed) {
      return false;
    }

    state.initialized = true;

    const initialMode =
      CONFIG.validModes.includes(window.MARKET?.marketMode)
        ? window.MARKET.marketMode
        : CONFIG.defaultMode;

    bindAll();

    setSide(CONFIG.defaultSide);

    setMode(initialMode, {
      preserveInputs: true,
    });

    if (dom.marginModeSel) {
      const marginMode = String(
        dom.marginModeSel.value || "isolated"
      ).toLowerCase();

      setText(
        dom.riskBadge,
        marginMode === "cross" ? "Cross" : "Isolated"
      );
    }

    if (dom.percentInput) {
      dom.percentInput.value = "0";
    }

    resetPercent();

    syncPairUI();
    syncInitialPrice();
    syncTimeframeUI();

    updateAvailableBalanceUI();
    refreshActionButtons();

    console.log("[BLOXIO TRADE] V3.0 READY");

    dispatch("bloxio:trade-ready", {
      mode: state.mode,
      pair: getPair().full,
    });

    return true;
  }

  /* =======================================================
     36. DESTROY
  ======================================================= */

  function destroy() {
    if (state.destroyed) return;

    state.destroyed = true;
    state.initialized = false;

    removeAllListeners();
    removeAllTimers();

    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }

    window.__BLOXIO_TRADE_TERMINAL__ = false;

    console.log("[BLOXIO TRADE] DESTROYED");
  }

  /* =======================================================
     37. PUBLIC API
  ======================================================= */

  window.BLOXIO_TRADE = {
    state,

    init,
    destroy,

    setMode,
    setSide,

    syncPairUI,
    syncTotal,

    updateRequiredMargin,
    updateAvailableBalanceUI,

    applyPercentToAmount,

    submitOrder,

    refreshActionButtons,
  };

  /* =======================================================
     38. START
  ======================================================= */

  init();

})();
