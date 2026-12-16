/* =========================================================
   BLOXIO TRADE — Trading Terminal Controller V4.1 (Real)
   public/bx/trade.js

   Compatible with:
   - trade.html V2.0 (Bitget Clone)
   - trade.css V2.0
   - custom-select.js (hidden inputs)
   - market.js V14.2 (Real Market Edition)
   - chart.bloxio.js (Real Market Edition)
   - futures.js / spot.js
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
    // Pair
    pairSelect: $("tradePairSelect"),
    pairSelectWrapper: $("tradePairSelectWrapper"),
    baseIcon: $("tradeBaseIcon"),
    contractLabel: $("tradeContractLabel"),
    changeBadge: $("marketChange"),

    // Inputs
    priceInput: $("orderPrice"),
    amountInput: $("orderAmount"),
    totalInput: $("orderTotal"),
    percentInput: $("bxTradePercent"),
    percentOutput: $("tradePercentOutput"),

    // Action buttons
    actionBuyBtn: $("actionBtn"),
    actionSellBtn: $("actionSellBtn"),

    // Order controls (hidden inputs written by custom-select.js)
    orderTypeSel: $("bxOrderType"),
    timeInForceSel: $("bxTimeInForce"),
    leverageSel: $("bxLeverage"),
    marginModeSel: $("bxMarginMode"),
    marketQuoteSel: $("bxMarketQuote"),

    // Wrappers (custom-select roots)
    orderTypeWrapper: $("bxOrderTypeWrapper"),
    timeInForceWrapper: $("bxTimeInForceWrapper"),
    leverageWrapper: $("bxLeverageWrapper"),
    marginModeWrapper: $("bxMarginModeWrapper"),
    marketQuoteWrapper: $("bxMarketQuoteWrapper"),

    // Risk
    riskBadge: $("bxRiskMode"),

    // Header / overview
    marketPair: $("marketPair"),
    tradeTitle: $("tradeTitle"),
    tradeMarkPrice: $("tradeMarkPrice"),

    // Order panel
    tradeRequiredMargin: $("tradeRequiredMargin"),
    tradeAvailable: $("bxTradeAvailable"),
    tradeMaxAmount: $("tradeMaxAmount"),

    // Side tabs
    buyTab: $("buyTab"),
    sellTab: $("sellTab"),

    // BBO
    bboButton: $("tradeBboBtn"),

    // Panels
    chartPanel: $("tradeChartPanel"),
    chartContainer: $("marketChart"),
    recentPanel: $("tradeRecentPanel"),
    infoPanel: $("tradeInfoPanel"),

    // Futures info
    fundingRate: $("tradeFundingRate"),
    openInterest: $("tradeOpenInterest"),

    // Mode controls
    modeControls: document.querySelector(".trade-mode-controls"),

    // Symbol labels
    baseSymbol: $("bxBaseSymbol"),
    quoteSymbol: $("bxQuoteSymbol"),
    totalSymbol: $("bxTotalSymbol"),
    quantityUnit: $("tradeQuantityUnit"),
    totalUnit: $("tradeTotalUnit"),
  };

  /* =======================================================
     3. STATE — REAL MARKET EDITION
  ======================================================= */

  const state = {
    version: "4.1",
    feedMode: "real",
    isRealMarket: true,

    initialized: false,
    destroyed: false,

    // "buy" | "sell" — internal semantic (Open=Buy, Close=Sell)
    side: "buy",
    mode: "futures",

    isSubmitting: false,
    isChangingLeverage: false,
    isChangingMarginMode: false,

    priceManuallyEdited: false,
    lastMarketPrice: 0,
    lastMarketPair: null,
    realFeedOnline: true,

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
    feedMode: "real",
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
    validTimeframes: ["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"],

    spotTimeInForce: ["GTC", "IOC", "FOK"],
    futuresTimeInForce: ["GTC", "IOC", "FOK", "PostOnly"],
  };

  /* =======================================================
     5. HELPERS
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
    return parsed.toFixed(digits).replace(/\.?0+$/, "");
  }

  function setText(element, value) {
    if (element) element.textContent = String(value ?? "");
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
    if (type === "error") console.error("[BLOXIO TRADE]", message);
    else console.log("[BLOXIO TRADE]", message);
  }

  function dispatch(name, detail = {}) {
    document.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function safeCall(cb, ...args) {
    if (typeof cb !== "function") return undefined;
    try {
      return cb(...args);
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
    const candidates = [window.MARKET?.price, state.lastMarketPrice];
    for (const c of candidates) {
      const p = number(c);
      if (p > 0) return p;
    }
    return 0;
  }

  function getCurrentPrice() {
    const inputPrice = number(dom.priceInput?.value);
    if (inputPrice > 0) return inputPrice;
    return getMarketPrice();
  }

  function getIconPath(pairValue) {
    const base = String(pairValue || "").split(/[_/:-]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  }

  /* =======================================================
     7. CUSTOM SELECT SYNC
  ======================================================= */

  function syncCustomSelectState() {
    const marginMode = String(dom.marginModeSel?.value || "isolated").toLowerCase();
    if (dom.riskBadge) {
      setText(dom.riskBadge, marginMode === "cross" ? "Cross" : "Isolated");
    }

    const orderType = dom.orderTypeSel?.value || CONFIG.defaultOrderType;
    if (dom.priceInput) {
      const isMarket = orderType === "market";
      dom.priceInput.disabled = isMarket;
      if (isMarket) {
        const p = getMarketPrice();
        if (p > 0) dom.priceInput.value = formatInputNumber(p);
        state.priceManuallyEdited = false;
      }
    }
  }

  function observeHiddenInputs() {
    const map = [
      { el: dom.orderTypeSel, handler: handleOrderTypeChange },
      { el: dom.leverageSel, handler: handleLeverageChange },
      { el: dom.marginModeSel, handler: handleMarginModeChange },
      { el: dom.timeInForceSel, handler: () => {} },
      { el: dom.marketQuoteSel, handler: () => {} },
    ];

    map.forEach(({ el, handler }) => {
      if (!el) return;
      let lastValue = el.value;
      const timer = setInterval(() => {
        if (state.destroyed) {
          clearInterval(timer);
          return;
        }
        if (el.value !== lastValue) {
          lastValue = el.value;
          safeCall(handler);
        }
      }, 120);
      state.timers.add(timer);
    });
  }

  function handleCustomSelectChange(event) {
    const detail = event.detail || {};
    const id = detail.id;
    const value = detail.value;

    if (!id) return;

    if (id === "tradePairSelect" && value) {
      state.priceManuallyEdited = false;
      if (typeof window.MARKET?.connectPair === "function") {
        window.MARKET.connectPair(value);
      } else {
        syncPairUI();
      }
      return;
    }

    if (id === "bxOrderType") {
      handleOrderTypeChange();
      return;
    }

    if (id === "bxLeverage") {
      handleLeverageChange();
      return;
    }

    if (id === "bxMarginMode") {
      handleMarginModeChange();
    }
  }

  /* =======================================================
     8. ENGINE HELPERS
  ======================================================= */

  function getEngine() {
    return state.mode === "spot" ? window.BLOXIO_SPOT : window.BLOXIO_FUTURES;
  }

  function isEngineReady() {
    return typeof getEngine()?.submitOrder === "function";
  }

  function isAuthenticated() {
    if (window.AUTH?.state?.authenticated === true) return true;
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
    if (typeof window.AUTH?.openAuth === "function") window.AUTH.openAuth("login");
    else if (typeof window.AUTH?.showAuth === "function") window.AUTH.showAuth("login");
    else $("headerLoginBtn")?.click();
    return false;
  }

  /* =======================================================
     9. EVENT MANAGEMENT
  ======================================================= */

  function on(element, eventName, handler, options) {
    if (!element || typeof handler !== "function") return;
    element.addEventListener(eventName, handler, options);
    state.listeners.push({ element, eventName, handler, options });
  }

  function onDocument(eventName, handler) {
    on(document, eventName, handler);
  }

  function addTimer(callback, delay) {
    const timer = setTimeout(() => {
      state.timers.delete(timer);
      if (!state.destroyed) callback();
    }, delay);
    state.timers.add(timer);
    return timer;
  }

  function removeAllListeners() {
    state.listeners.forEach((item) => {
      item.element.removeEventListener(item.eventName, item.handler, item.options);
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
     10. SPOT BALANCE RESOLUTION
  ======================================================= */

  function getSpotAvailableBalance(asset) {
    const engine = window.BLOXIO_SPOT;
    const data = state.spotBalance ?? engine?.balance;
    if (!data || !asset) return 0;

    const wanted = String(asset).toUpperCase();

    if (Array.isArray(data)) {
      const item = data.find((entry) => {
        const symbol = String(entry?.asset ?? entry?.currency ?? "").toUpperCase();
        return symbol === wanted;
      });
      if (!item) return 0;
      return number(item.available ?? item.free ?? item.balance);
    }

    if (typeof data !== "object") return 0;

    const directAsset = String(data.asset ?? data.currency ?? "").toUpperCase();
    if (directAsset === wanted) {
      return number(data.available ?? data.free ?? data.balance);
    }

    const assetEntry = data[wanted];
    if (assetEntry && typeof assetEntry === "object") {
      return number(assetEntry.available ?? assetEntry.free ?? assetEntry.balance);
    }
    if (typeof assetEntry === "number") return number(assetEntry);

    if (typeof engine?.getAvailableBalance === "function") {
      const hasIdentity = Boolean(data.asset || data.currency);
      if (hasIdentity) {
        return number(engine.getAvailableBalance(data, wanted));
      }
    }

    return 0;
  }

  /* =======================================================
     11. FUTURES BALANCE RESOLUTION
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
    if (state.mode === "futures") return getFuturesAvailableBalance();
    return getSpotAvailableBalance(getPairAsset(state.side));
  }

  function updateAvailableBalanceUI() {
    if (!dom.tradeAvailable) return;

    const amount = getAvailableBalance();
    const asset = getPairAsset(state.side);

    dom.tradeAvailable.textContent =
      amount > 0 ? `${formatNumber(amount, 8)} ${asset}` : `— ${asset}`;

    if (dom.tradeMaxAmount) {
      const price = getCurrentPrice();
      if (amount > 0 && price > 0) {
        let maxAmount = 0;
        if (state.mode === "spot") {
          maxAmount = state.side === "buy" ? amount / price : amount;
        } else {
          const lev = Math.max(1, number(dom.leverageSel?.value) || 1);
          maxAmount = (amount * lev) / price;
        }
        dom.tradeMaxAmount.textContent = `${formatNumber(maxAmount, 8)} ${getPair().base}`;
      } else {
        dom.tradeMaxAmount.textContent = "—";
      }
    }
  }

  /* =======================================================
     12. ORDER TOTAL
  ======================================================= */

  function syncTotal() {
    if (!dom.totalInput) return;
    const price = getCurrentPrice();
    const amount = number(dom.amountInput?.value);
    if (price > 0 && amount > 0) {
      dom.totalInput.value = formatInputNumber(price * amount, CONFIG.totalPrecision);
    } else {
      dom.totalInput.value = "";
    }
  }

  /* =======================================================
     13. REQUIRED MARGIN
  ======================================================= */

  function calculateRequiredMargin() {
    if (state.mode !== "futures") return 0;
    const amount = number(dom.amountInput?.value);
    const price = getCurrentPrice();
    const leverage = clamp(dom.leverageSel?.value || 1, CONFIG.minLeverage, CONFIG.maxLeverage);
    if (amount <= 0 || price <= 0 || leverage <= 0) return 0;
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
      margin > 0 ? `${formatNumber(margin, 4)} USDT` : "—";
  }

  /* =======================================================
     14. AMOUNT PERCENTAGE
  ======================================================= */

  function applyPercentToAmount(percent) {
    const pct = clamp(percent, 0, CONFIG.maxPercent);
    if (!dom.amountInput) return;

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
        amount = (available * (pct / 100)) / price;
      } else {
        amount = available * (pct / 100);
      }
    } else {
      const leverage = Math.max(CONFIG.minLeverage, number(dom.leverageSel?.value) || 1);
      amount = (available * (pct / 100) * leverage) / price;
    }

    dom.amountInput.value = formatInputNumber(amount, CONFIG.amountPrecision);
    syncTotal();
    updateRequiredMargin();
  }

  function resetPercent() {
    if (dom.percentInput) {
      dom.percentInput.value = "0";
      dom.percentInput.style.setProperty("--trade-progress", "0%");
    }
    setText(dom.percentOutput, "0%");
  }

  function updatePercentUI(value) {
    const pct = clamp(value, 0, 100);
    setText(dom.percentOutput, `${pct}%`);
    if (dom.percentInput) {
      dom.percentInput.style.setProperty("--trade-progress", `${pct}%`);
    }
  }

  /* =======================================================
     15. PAIR UI
  ======================================================= */

  function syncPairUI() {
    const pair = getPair();

    if (dom.baseIcon) {
      dom.baseIcon.hidden = false;
      dom.baseIcon.src = getIconPath(pair.full);
      dom.baseIcon.alt = pair.base;
      dom.baseIcon.onerror = () => { dom.baseIcon.hidden = true; };
    }

    const symbols = {
      bxBaseSymbol: pair.base,
      tradeQuantityUnit: pair.base,
      bxQuoteSymbol: pair.quote,
      bxTotalSymbol: pair.quote,
      tradeTotalUnit: pair.quote,
    };
    Object.entries(symbols).forEach(([id, value]) => setText($(id), value));

    setText(dom.marketPair, `${pair.base}/${pair.quote}`);
    setText(
      dom.tradeTitle,
      `${pair.base}${pair.quote} ${state.mode === "futures" ? "Perpetual" : "Spot"}`
    );
    setText(
      dom.contractLabel,
      state.mode === "futures" ? "Perpetual" : "Spot"
    );

    if (dom.pairSelect && dom.pairSelect.value !== pair.full) {
      const exists = Array.from(dom.pairSelect.options || []).some(
        (opt) => opt.value === pair.full
      );
      if (exists) dom.pairSelect.value = pair.full;

      const trigger = dom.pairSelectWrapper?.querySelector(".custom-select-value");
      if (trigger) {
        trigger.textContent = `${pair.base}/${pair.quote}`;
      }
    }

    updateAvailableBalanceUI();
    syncTotal();
    updateRequiredMargin();
  }

  /* =======================================================
     16. SIDE MANAGEMENT (Open = Buy, Close = Sell)
  ======================================================= */

  function setSide(side) {
    if (!CONFIG.validSides.includes(side)) return;
    state.side = side;
    const isBuy = side === "buy";

    dom.buyTab?.classList.toggle("buy-active", isBuy);
    dom.sellTab?.classList.toggle("sell-active", !isBuy);
    dom.buyTab?.classList.toggle("active", isBuy);
    dom.sellTab?.classList.toggle("active", !isBuy);
    dom.buyTab?.setAttribute("aria-selected", String(isBuy));
    dom.sellTab?.setAttribute("aria-selected", String(!isBuy));

    dom.actionBuyBtn?.classList.toggle("is-buy", isBuy);
    dom.actionBuyBtn?.classList.toggle("is-sell", !isBuy);

    updateAvailableBalanceUI();

    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
  }

  /* =======================================================
     17. MODE MANAGEMENT
  ======================================================= */

  function setMode(mode, options = {}) {
    if (!CONFIG.validModes.includes(mode)) return;
    const changed = state.mode !== mode;
    state.mode = mode;

    $$("[data-bx-trade-mode]").forEach((button) => {
      const active = button.dataset.bxTradeMode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    $$("[data-bx-market-mode]").forEach((button) => {
      const active = button.dataset.bxMarketMode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    if (window.MARKET) {
      window.MARKET.marketMode = mode;
      safeCall(window.MARKET.renderBloxioPairs?.bind(window.MARKET));
    }

    if (dom.modeControls) {
      dom.modeControls.hidden = mode === "spot";
    }

    if (changed && !options.preserveInputs) {
      if (dom.amountInput) dom.amountInput.value = "";
      resetPercent();
    }

    syncPairUI();
    updateRequiredMargin();
    updateAvailableBalanceUI();
    refreshActionButtons();

    dispatch("bloxio:trade-mode-changed", { mode, feedMode: state.feedMode });
  }

  /* =======================================================
     18. BUTTON STATES
  ======================================================= */

  function refreshActionButtons() {
    const ready = isEngineReady();
    const disabled = !ready || state.isSubmitting || state.destroyed;
    const buttons = [dom.actionBuyBtn, dom.actionSellBtn];

    buttons.forEach((button) => {
      if (!button) return;
      button.disabled = disabled;
      button.setAttribute("aria-disabled", String(disabled));
      button.setAttribute("aria-busy", String(state.isSubmitting));
      button.title = ready ? "" : `${state.mode} execution engine is not ready`;
    });
  }

  /* =======================================================
     19. ORDER VALIDATION
  ======================================================= */

  function validateOrder(side) {
    if (!CONFIG.validSides.includes(side)) throw new Error("Invalid order side");

    const pair = getPair();
    if (!pair.full) throw new Error("Select a trading pair");

    const type = dom.orderTypeSel?.value || CONFIG.defaultOrderType;
    if (!CONFIG.validOrderTypes.includes(type)) throw new Error("Invalid order type");

    const amount = number(dom.amountInput?.value);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid order amount");

    const price = number(dom.priceInput?.value);
    if (type === "limit" && price <= 0) throw new Error("Enter a valid limit price");

    const timeInForce = dom.timeInForceSel?.value || CONFIG.defaultTimeInForce;
    const allowedTIF = state.mode === "spot" ? CONFIG.spotTimeInForce : CONFIG.futuresTimeInForce;
    if (!allowedTIF.includes(timeInForce)) throw new Error("Invalid time in force for this market");
    if (type === "market" && timeInForce === "PostOnly") {
      throw new Error("PostOnly is not valid for market orders");
    }

    const leverage = number(dom.leverageSel?.value);
    if (
      state.mode === "futures" &&
      (leverage < CONFIG.minLeverage || leverage > CONFIG.maxLeverage)
    ) {
      throw new Error("Invalid leverage");
    }

    const marginMode = String(dom.marginModeSel?.value || "isolated").toLowerCase();
    if (state.mode === "futures" && !["isolated", "cross"].includes(marginMode)) {
      throw new Error("Invalid margin mode");
    }

    return {
      pair: pair.full,
      side,
      type,
      amount,
      price: type === "limit" ? price : getMarketPrice(),
      timeInForce,
      leverage: state.mode === "futures" ? leverage : undefined,
      marginMode: state.mode === "futures" ? marginMode : undefined,
    };
  }

  /* =======================================================
     20. ORDER SUBMISSION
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
    if (order.type === "limit") payload.price = order.price;
    if (state.mode === "futures") {
      payload.leverage = order.leverage;
      payload.marginMode = order.marginMode;
    }

    try {
      const result = await engine.submitOrder(payload);
      state.lastOrderResult = result || null;

      if (result?.ok === true) {
        if (dom.amountInput) dom.amountInput.value = "";
        resetPercent();
        syncTotal();
        updateRequiredMargin();
        notify(
          `${state.mode === "spot" ? "Spot" : "Futures"} ${side} order submitted`,
          "success"
        );
        dispatch("bloxio:trade-order-submitted", {
          mode: state.mode, side, payload, result,
        });
        return result;
      }

      const message = result?.error || "Order submission failed";
      notify(message, "error");
      return result;
    } catch (error) {
      console.error("[BLOXIO TRADE] Order submission failed:", error);
      notify(error?.message || "Order submission failed", "error");
      return { ok: false, error: error?.message || "ORDER_FAILED" };
    } finally {
      state.isSubmitting = false;
      refreshActionButtons();
      updateAvailableBalanceUI();
    }
  }

  /* =======================================================
     21. ORDER BOOK → PRICE INPUT
  ======================================================= */

  function bindOrderBookClicks() {
    onDocument("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const row = target.closest(".orderbook-row");
      if (!row) return;

      const priceElement = row.querySelector(".orderbook-price");
      if (!priceElement || !dom.priceInput) return;

      const rawPrice = priceElement.textContent.replace(/,/g, "").trim();
      const price = number(rawPrice);
      if (price <= 0) return;

      dom.priceInput.value = formatInputNumber(price);
      state.priceManuallyEdited = true;
      syncTotal();
      updateRequiredMargin();
    });
  }

  /* =======================================================
     22. MARKET PRICE / CHANGE / FEED EVENTS
  ======================================================= */

  function handleMarketPrice(event) {
    const price = number(event.detail?.price);
    if (price <= 0) return;

    state.lastMarketPrice = price;
    state.realFeedOnline = true;
    setText(dom.tradeMarkPrice, formatNumber(price, 8));

    const change = number(event.detail?.change);
    if (dom.changeBadge && Number.isFinite(change)) {
      dom.changeBadge.textContent = `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
      dom.changeBadge.style.color = change >= 0
        ? "var(--tr-green)"
        : "var(--tr-red)";
    }

    const orderType = dom.orderTypeSel?.value;
    const isMarketOrder = orderType === "market";
    const isEmpty = !dom.priceInput?.value;

    if (
      dom.priceInput &&
      (isMarketOrder || !state.priceManuallyEdited || isEmpty)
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

    if (dom.amountInput) dom.amountInput.value = "";
    resetPercent();

    if (window.BXChart) {
      safeCall(window.BXChart.setPair?.bind(window.BXChart), nextPair);
      if (Array.isArray(window.MARKET?.candles) && window.MARKET.candles.length) {
        safeCall(window.BXChart.setData?.bind(window.BXChart), window.MARKET.candles);
      }
      safeCall(window.BXChart.resize?.bind(window.BXChart));
    }

    syncPairUI();
    updateAvailableBalanceUI();
  }

  function handleMarketError() {
    state.realFeedOnline = false;
  }

  /* =======================================================
     23. ORDER TYPE / LEVERAGE / MARGIN
  ======================================================= */

  function handleOrderTypeChange() {
    const isMarket = dom.orderTypeSel?.value === "market";
    if (dom.priceInput) {
      dom.priceInput.disabled = isMarket;
      if (isMarket) {
        const marketPrice = getMarketPrice();
        if (marketPrice > 0) dom.priceInput.value = formatInputNumber(marketPrice);
        state.priceManuallyEdited = false;
      }
    }
    syncTotal();
    updateRequiredMargin();
  }

  async function handleLeverageChange() {
    updateRequiredMargin();
    const leverage = number(dom.leverageSel?.value);
    if (leverage < CONFIG.minLeverage || leverage > CONFIG.maxLeverage) {
      notify("Invalid leverage value", "error");
      return;
    }

    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);

    updateAvailableBalanceUI();

    if (state.mode !== "futures") return;
    const engine = window.BLOXIO_FUTURES;
    if (typeof engine?.setLeverage !== "function") return;
    if (state.isChangingLeverage) return;

    state.isChangingLeverage = true;
    try {
      const result = await engine.setLeverage(leverage);
      if (result?.ok === false) {
        notify(result.error || "Unable to update leverage", "error");
      }
    } catch (error) {
      notify(error?.message || "Unable to update leverage", "error");
    } finally {
      state.isChangingLeverage = false;
    }
  }

  async function handleMarginModeChange() {
    if (state.mode !== "futures") return;

    const mode = String(dom.marginModeSel?.value || "isolated").toLowerCase();
    if (!["isolated", "cross"].includes(mode)) {
      notify("Invalid margin mode", "error");
      return;
    }

    setText(dom.riskBadge, mode === "cross" ? "Cross" : "Isolated");

    const engine = window.BLOXIO_FUTURES;
    if (typeof engine?.setMarginMode !== "function") return;
    if (state.isChangingMarginMode) return;

    state.isChangingMarginMode = true;
    try {
      const result = await engine.setMarginMode(mode);
      if (result?.ok === false) {
        notify(result.error || "Unable to update margin mode", "error");
      }
    } catch (error) {
      notify(error?.message || "Unable to update margin mode", "error");
    } finally {
      state.isChangingMarginMode = false;
    }
  }

  /* =======================================================
     24. BALANCE EVENTS
  ======================================================= */

  function handleSpotBalance(event) {
    const balance = event.detail?.balance;
    if (!balance) return;
    state.spotBalance = balance;
    updateAvailableBalanceUI();
    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
  }

  function handleFuturesBalance(event) {
    const balance = event.detail?.balance;
    if (!balance) return;
    state.futuresBalance = balance;
    updateAvailableBalanceUI();
    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
  }

  /* =======================================================
     25. FUTURES INFO
  ======================================================= */

  function handleFunding(event) {
    const funding = event.detail?.funding;
    if (!funding) return;
    const rate = number(funding.rate ?? funding.fundingRate);
    setText(dom.fundingRate, rate !== 0 ? `${(rate * 100).toFixed(4)}%` : "—");
  }

  function handleOpenInterest(event) {
    const interest = number(event.detail?.openInterest);
    setText(dom.openInterest, interest > 0 ? formatNumber(interest, 2) : "—");
  }

  /* =======================================================
     26. CHART LIFECYCLE — REAL MARKET SYNC
  ======================================================= */

  function ensureChart() {
    if (!dom.chartPanel) return;
    if (dom.chartPanel.hasAttribute("hidden")) return;

    const chartReady = Boolean(
      window.MARKET?.chartReady ||
      window.BXChart?.isReady?.()
    );

    if (chartReady) {
      safeCall(window.BXChart?.setPair?.bind(window.BXChart), getPair().full);
      if (Array.isArray(window.MARKET?.candles) && window.MARKET.candles.length) {
        safeCall(window.BXChart?.setData?.bind(window.BXChart), window.MARKET.candles);
      }
      safeCall(window.BXChart?.resize?.bind(window.BXChart));
      return;
    }

    if (window.MARKET) {
      safeCall(window.MARKET.initChart?.bind(window.MARKET));
    } else if (typeof window.BXChart?.init === "function") {
      safeCall(window.BXChart.init.bind(window.BXChart), {
        container: "marketChart",
        pair: getPair().full,
        timeframe: "1m",
        theme: "dark",
      });
    }

    addTimer(() => {
      safeCall(window.BXChart?.resize?.bind(window.BXChart));
    }, CONFIG.chartResizeDelay);
  }

  function bindChartResize() {
    if (!dom.chartPanel || typeof ResizeObserver === "undefined") return;
    state.observer = new ResizeObserver(() => {
      if (!state.destroyed && !dom.chartPanel.hasAttribute("hidden")) {
        safeCall(window.BXChart?.resize?.bind(window.BXChart));
      }
    });
    state.observer.observe(dom.chartPanel);
  }

  /* =======================================================
     27. VIEW / CONTENT TABS
  ======================================================= */

  function bindViewTabs() {
    $$("[data-trade-view]").forEach((button) => {
      on(button, "click", () => {
        const isChart = button.dataset.tradeView === "chart";
        $$("[data-trade-view]").forEach((item) => {
          const active = item === button;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        dom.chartPanel?.toggleAttribute("hidden", !isChart);
        dom.recentPanel?.toggleAttribute("hidden", isChart);
        if (isChart) ensureChart();
      });
    });
  }

  function bindContentTabs() {
    $$("[data-trade-content]").forEach((button) => {
      on(button, "click", () => {
        const tab = button.dataset.tradeContent;
        $$("[data-trade-content]").forEach((item) => {
          const active = item === button;
          item.classList.toggle("active", active);
          item.setAttribute("aria-selected", String(active));
        });
        dom.recentPanel?.toggleAttribute("hidden", tab !== "recent");
        dom.chartPanel?.toggleAttribute("hidden", tab !== "chart");
        dom.infoPanel?.toggleAttribute("hidden", tab !== "info");
        if (tab === "chart") ensureChart();
      });
    });
  }

  function bindTimeframes() {
    $$("[data-tf], .chart-time").forEach((button) => {
      on(button, "click", () => {
        const rawTf =
          button.dataset.tf ||
          button.dataset.timeframe ||
          button.textContent.trim();
        const timeframe = CONFIG.validTimeframes.includes(rawTf)
          ? rawTf
          : rawTf.toLowerCase();
        if (!timeframe) return;

        $$("[data-tf], .chart-time").forEach((item) => {
          item.classList.toggle("active", item === button);
        });

        if (typeof window.MARKET?.setTimeframe === "function") {
          window.MARKET.setTimeframe(timeframe);
        } else if (typeof window.BXChart?.setTimeframe === "function") {
          window.BXChart.setTimeframe(timeframe);
        }
      });
    });
  }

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
     28. EVENT BINDINGS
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
      const pct = clamp(dom.percentInput.value, 0, 100);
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
    on(dom.orderTypeSel, "change", handleOrderTypeChange);
    on(dom.pairSelect, "change", handlePairSelect);
    on(dom.leverageSel, "change", handleLeverageChange);
    on(dom.marginModeSel, "change", handleMarginModeChange);

    on(dom.actionBuyBtn, "click", () => submitOrder("buy"));
    on(dom.actionSellBtn, "click", () => submitOrder("sell"));
  }

  function bindModeTabs() {
    $$("[data-bx-trade-mode]").forEach((button) => {
      on(button, "click", () => {
        const mode = button.dataset.bxTradeMode;
        if (CONFIG.validModes.includes(mode)) setMode(mode);
      });
    });
  }

  function bindExternalEvents() {
    onDocument("bloxio:select-change", handleCustomSelectChange);
    onDocument("bloxio:market-price", handleMarketPrice);
    onDocument("bloxio:market-pair-changed", handleMarketPairChanged);
    onDocument("bloxio:market-error", handleMarketError);
    onDocument("bloxio:spot-balance", handleSpotBalance);
    onDocument("bloxio:futures-balance", handleFuturesBalance);
    onDocument("bloxio:futures-funding", handleFunding);
    onDocument("bloxio:futures-open-interest", handleOpenInterest);
    onDocument("bloxio:spot-ready", refreshActionButtons);
    onDocument("bloxio:futures-ready", refreshActionButtons);
    onDocument("bloxio:auth-changed", refreshActionButtons);
  }

  /* =======================================================
     29. INITIAL SYNCS
  ======================================================= */

  function syncTimeframeUI() {
    const activeTimeframe = window.MARKET?.timeframe || "1m";
    $$("[data-tf], .chart-time").forEach((button) => {
      const rawTf =
        button.dataset.tf ||
        button.dataset.timeframe ||
        button.textContent.trim();
      const timeframe = CONFIG.validTimeframes.includes(rawTf)
        ? rawTf
        : rawTf.toLowerCase();
      button.classList.toggle("active", timeframe === activeTimeframe);
    });
  }

  function syncInitialPrice() {
    const price = getMarketPrice();
    if (price <= 0) return;
    setText(dom.tradeMarkPrice, formatNumber(price, 8));
    if (dom.priceInput && !state.priceManuallyEdited && !dom.priceInput.value) {
      dom.priceInput.value = formatInputNumber(price);
    }
    syncTotal();
    updateRequiredMargin();
  }

  function getRealMarketState() {
    return {
      feedMode: state.feedMode,
      isRealMarket: state.isRealMarket,
      realFeedOnline: state.realFeedOnline,
      mode: state.mode,
      side: state.side,
      pair: getPair().full,
      marketPrice: getMarketPrice(),
      chartReady: Boolean(window.MARKET?.chartReady || window.BXChart?.isReady?.()),
    };
  }

  /* =======================================================
     30. INIT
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
    if (state.initialized || state.destroyed) return false;
    state.initialized = true;

    const initialMode = CONFIG.validModes.includes(window.MARKET?.marketMode)
      ? window.MARKET.marketMode
      : CONFIG.defaultMode;

    bindAll();
    observeHiddenInputs();

    setSide(CONFIG.defaultSide);
    setMode(initialMode, { preserveInputs: true });

    syncCustomSelectState();

    if (dom.percentInput) dom.percentInput.value = "0";
    resetPercent();

    syncPairUI();
    syncInitialPrice();
    syncTimeframeUI();
    updateAvailableBalanceUI();
    refreshActionButtons();

    console.log("[BLOXIO TRADE] V4.1 READY (REAL MARKET)");
    dispatch("bloxio:trade-ready", {
      feedMode: state.feedMode,
      isRealMarket: state.isRealMarket,
      mode: state.mode,
      pair: getPair().full,
    });
    return true;
  }

  /* =======================================================
     31. DESTROY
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
     32. PUBLIC API
  ======================================================= */

  window.BLOXIO_TRADE = {
    state,
    getRealMarketState,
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
     33. START
  ======================================================= */

  init();

})();
