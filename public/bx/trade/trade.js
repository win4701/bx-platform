/* =========================================================
   BLOXIO TRADE — UI Controller V2.0
   public/bx/trade.js
   - Delegates chart lifecycle to MARKET (single owner)
   - Listens to market events instead of polling
   - Wires order book clicks → price input
   - Prevents double-submit / double-percent
   - Full destroy() cleanup
========================================================= */
"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const root = document.body;

  if (!root || root.dataset.page !== "trade" || window.__BLOXIO_TRADE_TERMINAL__) return;
  window.__BLOXIO_TRADE_TERMINAL__ = true;

  /* =========================================================
     1. DOM REFERENCES
     ========================================================= */
  const dom = {
    pairSelect: byId("tradePairSelect"),
    priceInput: byId("orderPrice"),
    amountInput: byId("orderAmount"),
    totalInput: byId("orderTotal"),
    percentInput: byId("bxTradePercent"),
    percentOutput: byId("tradePercentOutput"),
    actionBuyBtn: byId("actionBtn"),
    actionSellBtn: byId("actionSellBtn"),
    orderTypeSel: byId("bxOrderType"),
    leverageSel: byId("bxLeverage"),
    marginModeSel: byId("bxMarginMode"),
    riskBadge: byId("bxRiskMode"),

    tradeBaseIcon: byId("tradeBaseIcon"),
    marketPair: byId("marketPair"),
    tradeTitle: byId("tradeTitle"),
    tradeContractLabel: byId("tradeContractLabel"),
    tradeMarkPrice: byId("tradeMarkPrice"),
    tradeRequiredMargin: byId("tradeRequiredMargin"),
    bxTradeAvailable: byId("bxTradeAvailable"),
    modeControls: document.querySelector(".trade-mode-controls"),

    chartPanel: byId("tradeChartPanel"),
    chartContainer: byId("marketChart"),
  };

  /* =========================================================
     2. STATE
     ========================================================= */
  const state = {
    side: "buy",
    mode: "futures",
    isSubmitting: false,
    priceManuallyEdited: false,   // ← V2: يمنع الكتابة فوق إدخال المستخدم
    lastMarketPrice: 0,
    listeners: [],                // ← V2: للتنظيف
    bound: new WeakSet(),
  };

  /* =========================================================
     3. HELPERS
     ========================================================= */
  const num = (val) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };

  const formatNum = (value, digits = 8) =>
    num(value).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    });

  const getPairParts = () => {
    const raw = window.MARKET?.pair || dom.pairSelect?.value || "BTC_USDT";
    const parts = String(raw).split(/[_/]/);
    return {
      base: parts[0] || "BTC",
      quote: parts[1] || "USDT",
      full: raw
    };
  };

  const getMarketPrice = () => {
    const v = Number(window.MARKET?.price);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };

  const getEngine = () =>
    state.mode === "futures" ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;

  const isEngineReady = () => typeof getEngine()?.submitOrder === "function";

  const getIconPath = (pairValue) => {
    const base = String(pairValue || "").split(/[_/]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  };

  const on = (el, event, handler, opts) => {
    if (!el || state.bound.has(el)) return;
    el.addEventListener(event, handler, opts);
    state.bound.add(el);
    state.listeners.push({ el, event, handler, opts });
  };

  const onDoc = (event, handler) => {
    document.addEventListener(event, handler);
    state.listeners.push({ el: document, event, handler });
  };

  /* =========================================================
     4. CHART — delegated to MARKET (single owner)
     =========================================================
     MARKET.initChart() is the ONLY place that calls BXChart.init().
     trade.js only asks MARKET to resize / ensure chart is ready.
  ========================================================= */
  function ensureChart() {
    if (!dom.chartPanel || dom.chartPanel.hasAttribute("hidden")) return;
    if (!window.MARKET) return;

    // If MARKET already initialized chart → just resize
    if (window.MARKET.chartReady) {
      window.BXChart?.resize?.();
      return;
    }

    // Otherwise let MARKET handle it (it has retry + fallback)
    window.MARKET.initChart?.();
    // After init, resize (chart panel just became visible)
    setTimeout(() => window.BXChart?.resize?.(), 100);
  }

  /* =========================================================
     5. CORE ACTIONS
     ========================================================= */
  function syncPairUI() {
    const { base, quote, full } = getPairParts();

    if (dom.tradeBaseIcon) {
      dom.tradeBaseIcon.hidden = false;
      dom.tradeBaseIcon.onerror = () => { dom.tradeBaseIcon.hidden = true; };
      dom.tradeBaseIcon.src = getIconPath(full);
      dom.tradeBaseIcon.alt = base;
    }

    const symbolMap = {
      bxBaseSymbol: base,
      tradeQuantityUnit: base,
      bxQuoteSymbol: quote,
      bxTotalSymbol: quote,
      tradeTotalUnit: quote,
    };
    Object.entries(symbolMap).forEach(([id, text]) => {
      const el = byId(id);
      if (el) el.textContent = text;
    });

    const pairText = `${base}/${quote}`;
    if (dom.marketPair) dom.marketPair.textContent = pairText;
    if (dom.tradeTitle) {
      dom.tradeTitle.textContent = `${base}${quote} ${state.mode === "futures" ? "Perpetual" : "Spot"}`;
    }
    if (dom.tradeContractLabel) {
      dom.tradeContractLabel.textContent = state.mode === "futures" ? "Perpetual" : "Spot";
    }

    // Sync select without triggering change
    if (dom.pairSelect && dom.pairSelect.value !== full) {
      const exists = [...dom.pairSelect.options].some(o => o.value === full);
      if (exists) dom.pairSelect.value = full;
    }

    syncTotal();
    updateRequiredMargin();
  }

  function syncTotal() {
    if (!dom.priceInput || !dom.amountInput || !dom.totalInput) return;
    const price = num(dom.priceInput.value);
    const amount = num(dom.amountInput.value);
    if (price > 0 && amount > 0) {
      dom.totalInput.value = (price * amount).toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
    } else {
      dom.totalInput.value = "";
    }
  }

  function updateRequiredMargin() {
    if (!dom.tradeRequiredMargin) return;
    if (state.mode !== "futures") {
      dom.tradeRequiredMargin.textContent = "—";
      return;
    }
    const amount = num(dom.amountInput?.value);
    const price = num(dom.priceInput?.value) || getMarketPrice();
    const leverage = num(dom.leverageSel?.value) || 1;
    const margin = amount > 0 && price > 0 ? (amount * price) / leverage : 0;
    dom.tradeRequiredMargin.textContent = margin > 0 ? `${formatNum(margin, 2)} USDT` : "—";
  }

  function refreshActionButtons() {
    const ready = isEngineReady();
    const reason = state.mode === "futures"
      ? "Futures execution engine is not connected yet."
      : "Spot execution engine is not connected yet.";

    [dom.actionBuyBtn, dom.actionSellBtn].forEach(btn => {
      if (!btn) return;
      btn.disabled = !ready || state.isSubmitting;
      btn.title = ready ? "" : reason;
      btn.setAttribute("aria-disabled", String(!ready || state.isSubmitting));
    });
  }

  function setSide(side) {
    state.side = side === "sell" ? "sell" : "buy";
    const isBuy = state.side === "buy";

    const buyTab = byId("buyTab");
    const sellTab = byId("sellTab");

    buyTab?.classList.toggle("buy-active", isBuy);
    sellTab?.classList.toggle("sell-active", !isBuy);
    buyTab?.classList.toggle("active", isBuy);
    sellTab?.classList.toggle("active", !isBuy);

    buyTab?.setAttribute("aria-selected", String(isBuy));
    sellTab?.setAttribute("aria-selected", String(!isBuy));

    // Update action button color
    if (dom.actionBuyBtn) {
      dom.actionBuyBtn.classList.toggle("is-buy", isBuy);
      dom.actionBuyBtn.classList.toggle("is-sell", !isBuy);
    }
  }

  function setMode(mode) {
    state.mode = mode === "spot" ? "spot" : "futures";

    // Sync top tabs
    document.querySelectorAll("[data-bx-trade-mode]").forEach(btn => {
      const active = btn.dataset.bxTradeMode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // Sync side tabs (market list)
    document.querySelectorAll("[data-bx-market-mode]").forEach(btn => {
      const active = btn.dataset.bxMarketMode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // ← V2: single source of truth
    if (window.MARKET) {
      window.MARKET.marketMode = state.mode;
      // Re-render market pairs with new mode label
      window.MARKET.renderBloxioPairs?.();
    }

    if (dom.modeControls) dom.modeControls.hidden = state.mode === "spot";

    syncPairUI();
    refreshActionButtons();
    updateRequiredMargin();
  }

  function applyPercentToAmount(pct) {
    if (pct <= 0) return;
    const available = num(window.BLOXIO_AVAILABLE_BALANCE);
    const leverage = state.mode === "futures" ? (num(dom.leverageSel?.value) || 1) : 1;
    const price = num(dom.priceInput?.value) || getMarketPrice();
    if (available <= 0 || price <= 0) return;

    const amount = (available * (pct / 100) * leverage) / price;
    if (dom.amountInput) {
      dom.amountInput.value = amount.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
    }
    syncTotal();
    updateRequiredMargin();
  }

  async function submitOrder(side) {
    if (state.isSubmitting) return;
    const engine = getEngine();
    if (typeof engine?.submitOrder !== "function") {
      refreshActionButtons();
      return;
    }

    // Validate
    const amount = num(dom.amountInput?.value);
    if (amount <= 0) {
      window.MARKET?.notify?.("Enter a valid amount", "error");
      return;
    }

    state.isSubmitting = true;
    refreshActionButtons();

    const payload = {
      pair: getPairParts().full,
      side,
      type: dom.orderTypeSel?.value || "limit",
      timeInForce: byId("bxTimeInForce")?.value || "GTC",
      price: num(dom.priceInput?.value),
      amount,
    };

    if (state.mode === "futures") {
      payload.leverage = num(dom.leverageSel?.value) || 1;
      payload.marginMode = dom.marginModeSel?.value || "isolated";
    }

    try {
      const result = await engine.submitOrder(payload);
      if (result?.ok) {
        if (dom.amountInput) dom.amountInput.value = "";
        syncTotal();
        updateRequiredMargin();
        window.MARKET?.notify?.("Order submitted", "success");
      } else if (result?.error) {
        window.MARKET?.notify?.(result.error, "error");
      }
    } catch (err) {
      console.error("[BLOXIO TRADE] submitOrder failed", err);
      window.MARKET?.notify?.(err.message || "Order failed", "error");
    } finally {
      state.isSubmitting = false;
      refreshActionButtons();
    }
  }

  /* =========================================================
     6. ORDER BOOK CLICK → PRICE INPUT  (NEW in V2)
     ========================================================= */
  function bindOrderBookClicks() {
    onDoc("click", (e) => {
      const row = e.target.closest(".orderbook-row");
      if (!row) return;
      const priceEl = row.querySelector(".orderbook-price");
      if (!priceEl) return;
      const price = num(priceEl.textContent.replace(/,/g, ""));
      if (price > 0 && dom.priceInput) {
        dom.priceInput.value = String(price);
        state.priceManuallyEdited = true;
        syncTotal();
        updateRequiredMargin();
      }
    });
  }

  /* =========================================================
     7. EVENT BINDINGS
     ========================================================= */

  // A. Side tabs
  on(byId("buyTab"), "click", () => setSide("buy"));
  on(byId("sellTab"), "click", () => setSide("sell"));

  // B. Inputs
  on(dom.priceInput, "input", () => {
    state.priceManuallyEdited = true;   // ← V2: احترام إدخال المستخدم
    syncTotal();
    updateRequiredMargin();
  });
  on(dom.amountInput, "input", () => {
    syncTotal();
    updateRequiredMargin();
  });

  // C. BBO button
  on(byId("tradeBboBtn"), "click", () => {
    const value = getMarketPrice();
    if (value && dom.priceInput) {
      dom.priceInput.value = String(value);
      state.priceManuallyEdited = false;
      syncTotal();
      updateRequiredMargin();
    }
  });

  // D. Percent slider — prevent double-apply
  on(dom.percentInput, "input", () => {
    const pct = num(dom.percentInput.value);
    if (dom.percentOutput) dom.percentOutput.textContent = `${pct}%`;
    dom.percentInput.style.setProperty("--trade-progress", `${pct}%`);
    applyPercentToAmount(pct);
  });

  // E. Order type
  on(dom.orderTypeSel, "change", (e) => {
    const isMarket = e.target.value === "market";
    if (dom.priceInput) {
      dom.priceInput.disabled = isMarket;
      if (isMarket) {
        const p = getMarketPrice();
        if (p) dom.priceInput.value = String(p);
        state.priceManuallyEdited = false;
      }
    }
    syncTotal();
    updateRequiredMargin();
  });

  // F. Pair select
  on(dom.pairSelect, "change", () => {
    const val = dom.pairSelect.value;
    if (window.MARKET?.connectPair) {
      window.MARKET.connectPair(val);
    } else {
      syncPairUI();
    }
  });

  // G. External market events
  onDoc("bloxio:market-price", (e) => {
    const price = Number(e.detail?.price);
    if (!Number.isFinite(price) || price <= 0) return;

    state.lastMarketPrice = price;

    // Update mark price display always
    if (dom.tradeMarkPrice) dom.tradeMarkPrice.textContent = formatNum(price);

    // ← V2: only overwrite price input if:
    //   - market order type, OR
    //   - user hasn't manually edited, OR
    //   - input is empty
    const isMarketType = dom.orderTypeSel?.value === "market";
    const isEmpty = !dom.priceInput?.value;
    if (dom.priceInput && !dom.priceInput.disabled &&
        (isMarketType || !state.priceManuallyEdited || isEmpty)) {
      dom.priceInput.value = String(price);
      syncTotal();
      updateRequiredMargin();
    }
  });

  onDoc("bloxio:market-pair-changed", (e) => {
    const next = e.detail?.pair;
    if (!next) return;
    // Reset manual edit flag on pair change
    state.priceManuallyEdited = false;
    syncPairUI();
  });

  // H. Mode tabs (trade.js side)
  document.querySelectorAll("[data-bx-trade-mode]").forEach(btn => {
    on(btn, "click", () => {
      const mode = btn.dataset.bxTradeMode;
      if (["futures", "spot"].includes(mode)) setMode(mode);
    });
  });

  // I. View toggle (Chart / Recent)
  document.querySelectorAll("[data-trade-view]").forEach(btn => {
    on(btn, "click", () => {
      document.querySelectorAll("[data-trade-view]").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });

      const isChart = btn.dataset.tradeView === "chart";
      const chartPanel = byId("tradeChartPanel");
      const recentPanel = byId("tradeRecentPanel");

      if (chartPanel) chartPanel.toggleAttribute("hidden", !isChart);
      if (recentPanel) recentPanel.toggleAttribute("hidden", isChart);

      if (isChart) ensureChart();
    });
  });

  // J. Content tabs
  document.querySelectorAll("[data-trade-content]").forEach(btn => {
    on(btn, "click", () => {
      document.querySelectorAll("[data-trade-content]").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });

      const tab = btn.dataset.tradeContent;
      const chartPanel = byId("tradeChartPanel");
      const recentPanel = byId("tradeRecentPanel");
      const infoPanel = byId("tradeInfoPanel");

      if (recentPanel) recentPanel.toggleAttribute("hidden", tab !== "recent");
      if (chartPanel) chartPanel.toggleAttribute("hidden", tab !== "chart");
      if (infoPanel) infoPanel.toggleAttribute("hidden", tab !== "info");

      if (tab === "chart") ensureChart();
    });
  });

  // K. Timeframe buttons — delegate to MARKET (single owner)
  document.querySelectorAll("[data-tf], .chart-time").forEach(btn => {
    on(btn, "click", () => {
      const tf = btn.dataset.tf || btn.dataset.timeframe ||
        btn.textContent.trim().toLowerCase();
      if (!tf) return;
      // MARKET handles chart + candles + active state
      if (window.MARKET?.setTimeframe) {
        window.MARKET.setTimeframe(tf);
      }
    });
  });

  // L. Leverage / margin mode
  on(dom.leverageSel, "change", () => {
    updateRequiredMargin();
    const pct = num(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setLeverage && isEngineReady()) {
      engine.setLeverage(num(dom.leverageSel.value));
    }
  });

  on(dom.marginModeSel, "change", () => {
    const mode = dom.marginModeSel.value || "isolated";
    if (dom.riskBadge) dom.riskBadge.textContent = mode === "cross" ? "Cross" : "Isolated";
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setMarginMode && isEngineReady()) {
      engine.setMarginMode(mode);
    }
  });

  // M. Action buttons
  on(dom.actionBuyBtn, "click", () => submitOrder(state.side));
  on(dom.actionSellBtn, "click", () => submitOrder("sell"));

  // N. Balance events
  onDoc("bloxio:spot-balance", (e) => {
    const data = e.detail?.balance;
    if (!data || !dom.bxTradeAvailable) return;
    const amount = window.BLOXIO_SPOT?.getAvailableBalance?.(data);
    dom.bxTradeAvailable.textContent = amount > 0 ? formatNum(amount, 8) : "—";
  });

  onDoc("bloxio:futures-balance", (e) => {
    const data = e.detail?.balance;
    if (!data || !dom.bxTradeAvailable) return;
    const amount = window.BLOXIO_FUTURES?.getAvailableBalance?.(data);
    dom.bxTradeAvailable.textContent = amount > 0 ? formatNum(amount, 8) : "—";
  });

  // O. Futures info
  onDoc("bloxio:futures-funding", (e) => {
    const funding = e.detail?.funding;
    if (!funding) return;
    const rate = num(funding.rate ?? funding.fundingRate);
    const el = byId("tradeFundingRate");
    if (el) el.textContent = rate !== 0 ? `${(rate * 100).toFixed(4)}%` : "—";
  });

  onDoc("bloxio:futures-open-interest", (e) => {
    const oi = num(e.detail?.openInterest);
    const el = byId("tradeOpenInterest");
    if (el) el.textContent = oi > 0 ? formatNum(oi, 2) : "—";
  });

  // P. Order book clicks → price input
  bindOrderBookClicks();

  // Q. Resize observer for chart panel
  if (dom.chartPanel && typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (!dom.chartPanel.hasAttribute("hidden")) {
        window.BXChart?.resize?.();
      }
    });
    ro.observe(dom.chartPanel);
    state.listeners.push({ el: null, ro });
  }

  /* =========================================================
     8. INITIALIZATION
     ========================================================= */
  function init() {
    // ← V2: sync mode with MARKET first
    if (window.MARKET?.marketMode) {
      state.mode = window.MARKET.marketMode;
    }

    syncPairUI();
    setSide("buy");
    setMode(state.mode);   // respects MARKET's current mode

    if (dom.percentOutput) dom.percentOutput.textContent = "0%";

    const initialPrice = getMarketPrice();
    if (initialPrice && dom.tradeMarkPrice) {
      dom.tradeMarkPrice.textContent = formatNum(initialPrice);
    }

    // Sync TF active state with MARKET
    const activeTf = window.MARKET?.timeframe || "1m";
    document.querySelectorAll("[data-tf], .chart-time").forEach(btn => {
      const tf = btn.dataset.tf || btn.dataset.timeframe ||
        btn.textContent.trim().toLowerCase();
      btn.classList.toggle("active", tf === activeTf);
    });

    // Retry engine readiness
    let retries = 0;
    const retryTimer = setInterval(() => {
      refreshActionButtons();
      if (isEngineReady() || ++retries > 20) clearInterval(retryTimer);
    }, 250);
    state.listeners.push({ el: null, timer: retryTimer });

    console.log("[BLOXIO TRADE] V2.0 READY");
  }

  /* =========================================================
     9. DESTROY (NEW in V2)
     ========================================================= */
  function destroy() {
    state.listeners.forEach(item => {
      if (item.timer) clearInterval(item.timer);
      if (item.ro) item.ro.disconnect();
      if (item.el && item.event && item.handler) {
        item.el.removeEventListener(item.event, item.handler, item.opts);
      }
    });
    state.listeners = [];
    window.__BLOXIO_TRADE_TERMINAL__ = false;
    console.log("[BLOXIO TRADE] DESTROYED");
  }

  window.BLOXIO_TRADE = { state, destroy, setMode, setSide };

  init();
})();
