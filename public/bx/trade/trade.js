/* =========================================================
   BLOXIO TRADE — Bitget-Style Trading Terminal Controller V5.0
   public/bx/trade.js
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
  const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));

  /* =======================================================
     2. DOM REFERENCES
  ======================================================= */
  const dom = {
    workspace: $("tradeWorkspace"),
    pairSelect: $("tradePairSelect"),
    pairSelectWrapper: $("tradePairSelectWrapper"),
    baseIcon: $("tradeBaseIcon"),
    contractLabel: $("tradeContractLabel"),
    changeBadge: $("marketChange"),
    marketPrice: $("marketPrice"),

    // Inputs
    priceInput: $("orderPrice"),
    amountInput: $("orderAmount"),
    totalInput: $("orderTotal"),
    percentInput: $("bxTradePercent"),
    percentOutput: $("tradePercentOutput"),
    sliderDots: $$(".trade-slider-dots span"),
    quickPctBtns: $$("[data-quick-pct]"),

    // TP/SL
    enableTpsl: $("bxEnableTpsl"),
    tpslFields: $("bxTpslFields"),
    tpInput: $("orderTakeProfit"),
    slInput: $("orderStopLoss"),

    // Action buttons
    actionBuyBtn: $("actionBtn"),
    actionSellBtn: $("actionSellBtn"),

    // Order controls (hidden inputs)
    orderTypeSel: $("bxOrderType"),
    timeInForceSel: $("bxTimeInForce"),
    leverageSel: $("bxLeverage"),
    marginModeSel: $("bxMarginMode"),
    marketQuoteSel: $("bxMarketQuote"),

    // Risk & Header
    riskBadge: $("bxRiskMode"),
    marketPair: $("marketPair"),
    tradeTitle: $("tradeTitle"),
    tradeMarkPrice: $("tradeMarkPrice"),

    // Balances
    tradeRequiredMargin: $("tradeRequiredMargin"),
    tradeAvailable: $("bxTradeAvailable"),
    tradeMaxAmount: $("tradeMaxAmount"),

    // Side tabs
    buyTab: $("buyTab"),
    sellTab: $("sellTab"),
    bboButton: $("tradeBboBtn"),

    // Ratio Bar
    ratioBuy: $("ratioBuy"),
    ratioSell: $("ratioSell"),
    ratioFillBuy: $("ratioFillBuy"),
    ratioFillSell: $("ratioFillSell"),

    // Panels
    chartPanel: $("tradeChartPanel"),
    chartContainer: $("marketChart"),
    recentPanel: $("tradeRecentPanel"),
    infoPanel: $("tradeInfoPanel"),

    // Futures info
    fundingRate: $("tradeFundingRate"),
    openInterest: $("tradeOpenInterest"),
    modeControls: $("tradeModeControls"),
  };

  /* =======================================================
     3. STATE & CONFIG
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
    observers: [],
    lastOrderResult: null,
  };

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
     4. HELPERS
  ======================================================= */
  function number(value) {
    if (value === null || value === undefined || value === "") return 0;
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
     5. PAIR & PRICE HELPERS
  ======================================================= */
  function getPair() {
    const raw = window.MARKET?.pair || dom.pairSelect?.value || CONFIG.defaultPair;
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
    return state.mode === "spot" ? (side === "buy" ? pair.quote : pair.base) : "USDT";
  }

  function getMarketPrice() {
    for (const candidate of [window.MARKET?.price, state.lastMarketPrice]) {
      const p = number(candidate);
      if (p > 0) return p;
    }
    return 0;
  }

  function getCurrentPrice() {
    const inputPrice = number(dom.priceInput?.value);
    return inputPrice > 0 ? inputPrice : getMarketPrice();
  }

  function getIconPath(pairValue) {
    const base = String(pairValue || "").split(/[_/:-]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  }

  /* =======================================================
     6. EVENT & OBSERVER MANAGEMENT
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

  function observeHiddenInputs() {
    const bindings = [
      { el: dom.pairSelect, handler: handlePairSelect },
      { el: dom.orderTypeSel, handler: handleOrderTypeChange },
      { el: dom.leverageSel, handler: handleLeverageChange },
      { el: dom.marginModeSel, handler: handleMarginModeChange },
    ];

    bindings.forEach(({ el, handler }) => {
      if (!el) return;
      let prev = el.value;
      const checkChange = () => {
        if (el.value !== prev) {
          prev = el.value;
          safeCall(handler);
        }
      };

      on(el, "change", checkChange);

      if (typeof MutationObserver !== "undefined") {
        const obs = new MutationObserver(checkChange);
        obs.observe(el, { attributes: true, attributeFilter: ["value"] });
        state.observers.push(obs);
      }

      const wrapper = el.closest(".custom-select");
      if (wrapper) {
        on(wrapper, "click", () => addTimer(checkChange, 10));
      }
    });
  }

  function removeAllListeners() {
    state.listeners.forEach((item) => {
      item.element.removeEventListener(item.eventName, item.handler, item.options);
    });
    state.listeners = [];
  }

  function removeAllTimers() {
    state.timers.forEach((t) => {
      clearTimeout(t);
      clearInterval(t);
    });
    state.timers.clear();
  }

  /* =======================================================
     7. ENGINE & AUTH HELPERS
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
     8. BALANCE & MARGIN CALCULATIONS
  ======================================================= */
  function getSpotAvailableBalance(asset) {
    const engine = window.BLOXIO_SPOT;
    const data = state.spotBalance ?? engine?.balance;
    if (!data || !asset) return 0;

    const wanted = String(asset).toUpperCase();

    if (Array.isArray(data)) {
      const item = data.find(
        (entry) => String(entry?.asset ?? entry?.currency ?? "").toUpperCase() === wanted
      );
      return item ? number(item.available ?? item.free ?? item.balance) : 0;
    }

    if (typeof data !== "object") return 0;

    if (String(data.asset ?? data.currency ?? "").toUpperCase() === wanted) {
      return number(data.available ?? data.free ?? data.balance);
    }

    const assetEntry = data[wanted];
    if (assetEntry && typeof assetEntry === "object") {
      return number(assetEntry.available ?? assetEntry.free ?? assetEntry.balance);
    }
    if (typeof assetEntry === "number") return number(assetEntry);

    if (typeof engine?.getAvailableBalance === "function" && (data.asset || data.currency)) {
      return number(engine.getAvailableBalance(data, wanted));
    }

    return 0;
  }

  function getFuturesAvailableBalance() {
    const engine = window.BLOXIO_FUTURES;
    const data = state.futuresBalance ?? engine?.balance;
    if (!data) return 0;
    if (typeof engine?.getAvailableBalance === "function") {
      return number(engine.getAvailableBalance(data));
    }
    if (typeof data !== "object") return 0;
    return number(
      data.availableMargin ?? data.available ?? data.availableBalance ?? data.free ?? data.balance
    );
  }

  function getAvailableBalance() {
    return state.mode === "futures"
      ? getFuturesAvailableBalance()
      : getSpotAvailableBalance(getPairAsset(state.side));
  }

  function updateAvailableBalanceUI() {
    if (!dom.tradeAvailable) return;
    const amount = getAvailableBalance();
    const asset = getPairAsset(state.side);

    dom.tradeAvailable.textContent =
      amount > 0 ? `${formatNumber(amount, 6)} ${asset}` : `— ${asset}`;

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
        dom.tradeMaxAmount.textContent = `${formatNumber(maxAmount, 6)} ${getPair().base}`;
      } else {
        dom.tradeMaxAmount.textContent = "—";
      }
    }
  }

  function syncTotal() {
    if (!dom.totalInput) return;
    const price = getCurrentPrice();
    const amount = number(dom.amountInput?.value);
    dom.totalInput.value =
      price > 0 && amount > 0 ? formatInputNumber(price * amount, CONFIG.totalPrecision) : "";
  }

  function calculateRequiredMargin() {
    const amount = number(dom.amountInput?.value);
    const price = getCurrentPrice();
    if (amount <= 0 || price <= 0) return 0;
    if (state.mode === "spot") return amount * price;
    const leverage = clamp(dom.leverageSel?.value || 1, CONFIG.minLeverage, CONFIG.maxLeverage);
    return leverage > 0 ? (amount * price) / leverage : 0;
  }

  function updateRequiredMargin() {
    if (!dom.tradeRequiredMargin) return;
    const cost = calculateRequiredMargin();
    const quote = state.mode === "futures" ? "USDT" : getPair().quote;
    dom.tradeRequiredMargin.textContent = cost > 0 ? `${formatNumber(cost, 4)} ${quote}` : "—";
  }

  /* =======================================================
     9. BITGET SLIDER & PERCENTAGE LOGIC
  ======================================================= */
  function updatePercentUI(value) {
    const pct = clamp(value, 0, 100);
    setText(dom.percentOutput, `${Math.round(pct)}%`);
    if (dom.percentInput) {
      dom.percentInput.value = String(pct);
      dom.percentInput.style.setProperty("--trade-progress", `${pct}%`);
    }
    dom.sliderDots.forEach((dot) => {
      const dotPct = number(dot.dataset.pct);
      dot.classList.toggle("active", pct >= dotPct && pct > 0);
    });
  }

  function applyPercentToAmount(percent) {
    const pct = clamp(percent, 0, CONFIG.maxPercent);
    updatePercentUI(pct);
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
      amount = state.side === "buy" ? (available * (pct / 100)) / price : available * (pct / 100);
    } else {
      const leverage = Math.max(CONFIG.minLeverage, number(dom.leverageSel?.value) || 1);
      amount = (available * (pct / 100) * leverage) / price;
    }

    dom.amountInput.value = formatInputNumber(amount, CONFIG.amountPrecision);
    syncTotal();
    updateRequiredMargin();
  }

  function resetPercent() {
    updatePercentUI(0);
  }

  /* =======================================================
     10. PAIR, SIDE & MODE SYNC
  ======================================================= */
  function syncPairUI() {
    const pair = getPair();

    if (dom.baseIcon) {
      dom.baseIcon.hidden = false;
      dom.baseIcon.src = getIconPath(pair.full);
      dom.baseIcon.alt = pair.base;
      dom.baseIcon.onerror = () => {
        dom.baseIcon.hidden = true;
      };
    }

    const symbols = {
      bxBaseSymbol: pair.base,
      tradeQuantityUnit: pair.base,
      bxQuoteSymbol: pair.quote,
    };
    Object.entries(symbols).forEach(([id, value]) => setText($(id), value));

    setText(dom.marketPair, `${pair.base}/${pair.quote}`);
    setText(
      dom.tradeTitle,
      `${pair.base}${pair.quote} ${state.mode === "futures" ? "Perpetual" : "Spot"}`
    );
    setText(dom.contractLabel, state.mode === "futures" ? "Perpetual" : "Spot");

    const trigger = dom.pairSelectWrapper?.querySelector(".custom-select-value");
    if (trigger) trigger.textContent = `${pair.base}/${pair.quote}`;

    // Update Bitget Buy/Sell labels per mode
    if (state.mode === "futures") {
      const isClose = state.side === "sell";
      setText(dom.actionBuyBtn, isClose ? "Close Short" : "Open Long");
      setText(dom.actionSellBtn, isClose ? "Close Long" : "Open Short");
    } else {
      setText(dom.actionBuyBtn, `Buy ${pair.base}`);
      setText(dom.actionSellBtn, `Sell ${pair.base}`);
    }

    updateAvailableBalanceUI();
    syncTotal();
    updateRequiredMargin();
  }

  function setSide(side) {
    if (!CONFIG.validSides.includes(side)) return;
    state.side = side;
    const isBuy = side === "buy";

    dom.buyTab?.classList.toggle("buy-active", isBuy);
    dom.buyTab?.classList.toggle("active", isBuy);
    dom.buyTab?.setAttribute("aria-selected", String(isBuy));

    dom.sellTab?.classList.toggle("sell-active", !isBuy);
    dom.sellTab?.classList.toggle("active", !isBuy);
    dom.sellTab?.setAttribute("aria-selected", String(!isBuy));

    syncPairUI();

    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
  }

  function setMode(mode, options = {}) {
    if (!CONFIG.validModes.includes(mode)) return;
    const changed = state.mode !== mode;
    state.mode = mode;

    $$("[data-bx-trade-mode]").forEach((btn) => {
      const active = btn.dataset.bxTradeMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    $$("[data-bx-market-mode]").forEach((btn) => {
      const active = btn.dataset.bxMarketMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // Update top tabs text (Bitget: Open/Close for Futures vs Buy/Sell for Spot)
    setText(dom.buyTab, mode === "futures" ? "Open" : "Buy");
    setText(dom.sellTab, mode === "futures" ? "Close" : "Sell");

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
    refreshActionButtons();
    dispatch("bloxio:trade-mode-changed", { mode });
  }

  function refreshActionButtons() {
    const ready = isEngineReady();
    const disabled = !ready || state.isSubmitting || state.destroyed;

    [dom.actionBuyBtn, dom.actionSellBtn].forEach((button) => {
      if (!button) return;
      button.disabled = disabled;
      button.setAttribute("aria-disabled", String(disabled));
      button.setAttribute("aria-busy", String(state.isSubmitting));
    });
  }

  /* =======================================================
     11. VALIDATION & ORDER EXECUTION
  ======================================================= */
  function validateOrder(side) {
    if (!CONFIG.validSides.includes(side)) throw new Error("Invalid order side");

    const pair = getPair();
    if (!pair.full) throw new Error("Select a trading pair");

    const type = dom.orderTypeSel?.value || CONFIG.defaultOrderType;
    if (!CONFIG.validOrderTypes.includes(type)) throw new Error("Invalid order type");

    const amount = number(dom.amountInput?.value);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid order quantity");

    const price = number(dom.priceInput?.value);
    if (type === "limit" && price <= 0) throw new Error("Enter a valid limit price");

    const timeInForce = dom.timeInForceSel?.value || CONFIG.defaultTimeInForce;
    const allowedTIF = state.mode === "spot" ? CONFIG.spotTimeInForce : CONFIG.futuresTimeInForce;
    if (!allowedTIF.includes(timeInForce)) throw new Error("Invalid time in force");

    const leverage = number(dom.leverageSel?.value);
    if (
      state.mode === "futures" &&
      (leverage < CONFIG.minLeverage || leverage > CONFIG.maxLeverage)
    ) {
      throw new Error("Invalid leverage");
    }

    const marginMode = String(dom.marginModeSel?.value || "isolated").toLowerCase();
    const tpslEnabled = Boolean(dom.enableTpsl?.checked);
    const takeProfit = tpslEnabled ? number(dom.tpInput?.value) : 0;
    const stopLoss = tpslEnabled ? number(dom.slInput?.value) : 0;

    return {
      pair: pair.full,
      side,
      positionAction: state.mode === "futures" ? state.side : undefined,
      type,
      amount,
      price: type === "limit" ? price : getMarketPrice(),
      timeInForce,
      leverage: state.mode === "futures" ? leverage : undefined,
      marginMode: state.mode === "futures" ? marginMode : undefined,
      takeProfit: takeProfit > 0 ? takeProfit : undefined,
      stopLoss: stopLoss > 0 ? stopLoss : undefined,
    };
  }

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
    if (order.takeProfit) payload.takeProfit = order.takeProfit;
    if (order.stopLoss) payload.stopLoss = order.stopLoss;
    if (state.mode === "futures") {
      payload.leverage = order.leverage;
      payload.marginMode = order.marginMode;
      payload.reduceOnly = state.side === "sell";
    }

    try {
      const result = await engine.submitOrder(payload);
      state.lastOrderResult = result || null;

      if (result?.ok === true) {
        if (dom.amountInput) dom.amountInput.value = "";
        if (dom.tpInput) dom.tpInput.value = "";
        if (dom.slInput) dom.slInput.value = "";
        resetPercent();
        syncTotal();
        updateRequiredMargin();
        notify(
          `${state.mode === "spot" ? "Spot" : "Futures"} ${side.toUpperCase()} order submitted`,
          "success"
        );
        dispatch("bloxio:trade-order-submitted", { mode: state.mode, side, payload, result });
        return result;
      }

      notify(result?.error || "Order submission failed", "error");
      return result;
    } catch (error) {
      notify(error?.message || "Order submission failed", "error");
      return { ok: false, error: error?.message || "ORDER_FAILED" };
    } finally {
      state.isSubmitting = false;
      refreshActionButtons();
      updateAvailableBalanceUI();
    }
  }

  /* =======================================================
     12. LIVE FEED, ORDERBOOK & CONTROLS
  ======================================================= */
  function updateRatioBar(buyPct = 50) {
    const b = clamp(Math.round(buyPct), 5, 95);
    const s = 100 - b;
    setText(dom.ratioBuy, `B ${b}%`);
    setText(dom.ratioSell, `${s}% S`);
    if (dom.ratioFillBuy) dom.ratioFillBuy.style.width = `${b}%`;
    if (dom.ratioFillSell) dom.ratioFillSell.style.width = `${s}%`;
  }

  function handleMarketPrice(event) {
    const price = number(event.detail?.price);
    if (price <= 0) return;

    const prevPrice = state.lastMarketPrice;
    state.lastMarketPrice = price;

    setText(dom.tradeMarkPrice, formatNumber(price, 6));

    if (dom.marketPrice) {
      dom.marketPrice.classList.toggle("negative", prevPrice > 0 && price < prevPrice);
    }

    const change = number(event.detail?.change);
    if (dom.changeBadge && Number.isFinite(change)) {
      const isNeg = change < 0;
      dom.changeBadge.textContent = `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
      dom.changeBadge.classList.toggle("negative", isNeg);
      dom.changeBadge.classList.toggle("positive", !isNeg);
      updateRatioBar(50 + change * 2.5);
    }

    const isMarketOrder = dom.orderTypeSel?.value === "market";
    if (dom.priceInput && (isMarketOrder || !state.priceManuallyEdited || !dom.priceInput.value)) {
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
    syncPairUI();
  }

  function handleOrderTypeChange() {
    const isMarket = dom.orderTypeSel?.value === "market";
    if (dom.priceInput) {
      dom.priceInput.disabled = isMarket;
      dom.priceInput.placeholder = isMarket ? "Market price" : "0.00";
      if (isMarket) {
        const p = getMarketPrice();
        if (p > 0) dom.priceInput.value = formatInputNumber(p);
        state.priceManuallyEdited = false;
      }
    }
    syncTotal();
    updateRequiredMargin();
  }

  async function handleLeverageChange() {
    updateRequiredMargin();
    updateAvailableBalanceUI();
    const leverage = number(dom.leverageSel?.value);
    if (leverage < CONFIG.minLeverage || leverage > CONFIG.maxLeverage) return;

    const pct = number(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);

    if (state.mode !== "futures" || state.isChangingLeverage) return;
    const engine = window.BLOXIO_FUTURES;
    if (typeof engine?.setLeverage !== "function") return;

    state.isChangingLeverage = true;
    try {
      const res = await engine.setLeverage(leverage);
      if (res?.ok === false) notify(res.error || "Unable to update leverage", "error");
    } finally {
      state.isChangingLeverage = false;
    }
  }

  async function handleMarginModeChange() {
    if (state.mode !== "futures") return;
    const mode = String(dom.marginModeSel?.value || "isolated").toLowerCase();
    if (!["isolated", "cross"].includes(mode)) return;

    if (state.isChangingMarginMode) return;
    const engine = window.BLOXIO_FUTURES;
    if (typeof engine?.setMarginMode !== "function") return;

    state.isChangingMarginMode = true;
    try {
      const res = await engine.setMarginMode(mode);
      if (res?.ok === false) notify(res.error || "Unable to update margin mode", "error");
    } finally {
      state.isChangingMarginMode = false;
    }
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
     13. CHART & VIEW TABS
  ======================================================= */
  function ensureChart() {
    if (!dom.chartPanel || dom.chartPanel.hasAttribute("hidden") || !window.MARKET) return;
    if (window.MARKET.chartReady) {
      safeCall(window.BXChart?.resize?.bind(window.BXChart));
      return;
    }
    safeCall(window.MARKET.initChart?.bind(window.MARKET));
    addTimer(() => safeCall(window.BXChart?.resize?.bind(window.BXChart)), CONFIG.chartResizeDelay);
  }

  function bindViewTabs() {
    $$("[data-trade-view]").forEach((button) => {
      on(button, "click", () => {
        const isChart = button.dataset.tradeView === "chart";
        $$("[data-trade-view]").forEach((item) => {
          const active = item === button;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        dom.workspace?.classList.toggle("is-chart-view", isChart);
        if (isChart) {
          dom.chartPanel?.removeAttribute("hidden");
          ensureChart();
        }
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

  /* =======================================================
     14. BIND ALL & LIFECYCLE
  ======================================================= */
  function bindAll() {
    on(dom.buyTab, "click", () => setSide("buy"));
    on(dom.sellTab, "click", () => setSide("sell"));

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
      applyPercentToAmount(clamp(dom.percentInput.value, 0, 100));
    });

    dom.quickPctBtns.forEach((btn) => {
      on(btn, "click", () => applyPercentToAmount(number(btn.dataset.quickPct)));
    });

    on(dom.enableTpsl, "change", () => {
      if (dom.tpslFields) dom.tpslFields.hidden = !dom.enableTpsl.checked;
    });

    on(dom.bboButton, "click", () => {
      const price = getMarketPrice();
      if (price <= 0 || !dom.priceInput) return;
      dom.priceInput.value = formatInputNumber(price);
      state.priceManuallyEdited = false;
      syncTotal();
      updateRequiredMargin();
    });

    on(dom.actionBuyBtn, "click", () => submitOrder("buy"));
    on(dom.actionSellBtn, "click", () => submitOrder("sell"));

    $$("[data-bx-trade-mode]").forEach((button) => {
      on(button, "click", () => {
        const mode = button.dataset.bxTradeMode;
        if (CONFIG.validModes.includes(mode)) setMode(mode);
      });
    });

    onDocument("click", (event) => {
      const row = event.target instanceof Element ? event.target.closest(".orderbook-row") : null;
      const priceEl = row?.querySelector(".orderbook-price");
      if (!priceEl || !dom.priceInput) return;
      const price = number(priceEl.textContent.replace(/,/g, "").trim());
      if (price > 0) {
        dom.priceInput.value = formatInputNumber(price);
        state.priceManuallyEdited = true;
        syncTotal();
        updateRequiredMargin();
      }
    });

    onDocument("bloxio:market-price", handleMarketPrice);
    onDocument("bloxio:market-pair-changed", handleMarketPairChanged);
    onDocument("bloxio:spot-balance", (e) => {
      if (e.detail?.balance) {
        state.spotBalance = e.detail.balance;
        updateAvailableBalanceUI();
      }
    });
    onDocument("bloxio:futures-balance", (e) => {
      if (e.detail?.balance) {
        state.futuresBalance = e.detail.balance;
        updateAvailableBalanceUI();
      }
    });
    onDocument("bloxio:futures-funding", (e) => {
      const rate = number(e.detail?.funding?.rate ?? e.detail?.funding?.fundingRate);
      setText(dom.fundingRate, rate !== 0 ? `${(rate * 100).toFixed(4)}%` : "—");
    });
    onDocument("bloxio:futures-open-interest", (e) => {
      const oi = number(e.detail?.openInterest);
      setText(dom.openInterest, oi > 0 ? formatNumber(oi, 2) : "—");
    });
    onDocument("bloxio:spot-ready", refreshActionButtons);
    onDocument("bloxio:futures-ready", refreshActionButtons);
    onDocument("bloxio:auth-changed", refreshActionButtons);

    bindViewTabs();
    bindContentTabs();

    $$("[data-tf], .chart-time").forEach((button) => {
      on(button, "click", () => {
        const tf = button.dataset.tf || button.textContent.trim().toLowerCase();
        if (tf && typeof window.MARKET?.setTimeframe === "function") {
          window.MARKET.setTimeframe(tf);
        }
      });
    });

    if (dom.chartPanel && typeof ResizeObserver !== "undefined") {
      const resizeObs = new ResizeObserver(() => {
        if (!state.destroyed && !dom.chartPanel.hasAttribute("hidden")) {
          safeCall(window.BXChart?.resize?.bind(window.BXChart));
        }
      });
      resizeObs.observe(dom.chartPanel);
      state.observers.push(resizeObs);
    }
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
    resetPercent();
    syncPairUI();
    updateAvailableBalanceUI();
    refreshActionButtons();
    ensureChart();

    dispatch("bloxio:trade-ready", { mode: state.mode, pair: getPair().full });
    return true;
  }

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    state.initialized = false;
    removeAllListeners();
    removeAllTimers();
    state.observers.forEach((obs) => obs.disconnect());
    state.observers = [];
    window.__BLOXIO_TRADE_TERMINAL__ = false;
  }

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

  init();
})();
