/* =========================================================
   BLOXIO TRADE — UI controller (Refactored & Enhanced)
   public/bx/trade.js
========================================================= */
"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const root = document.body;
  
  // منع التحميل المزدوج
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
    
    // UI Elements
    tradeBaseIcon: byId("tradeBaseIcon"),
    marketPair: byId("marketPair"),
    tradeTitle: byId("tradeTitle"),
    tradeContractLabel: byId("tradeContractLabel"),
    tradeMarkPrice: byId("tradeMarkPrice"),
    tradeRequiredMargin: byId("tradeRequiredMargin"),
    bxTradeAvailable: byId("bxTradeAvailable"),
    modeControls: document.querySelector(".trade-mode-controls"),
  };

  /* =========================================================
     2. STATE
     ========================================================= */
  const state = {
    side: "buy",       // "buy" | "sell"
    mode: "futures",   // "futures" | "spot"
    isSubmitting: false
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
    const parts = String(dom.pairSelect?.value || "BTC_USDT").split(/[_/]/);
    return {
      base: parts[0] || "BTC",
      quote: parts[1] || "USDT",
      full: dom.pairSelect?.value || "BTC_USDT"
    };
  };

  const getMarketPrice = () => {
    const value = Number(window.MARKET?.price);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };

  const getEngine = () => state.mode === "futures" ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;
  const isEngineReady = () => typeof getEngine()?.submitOrder === "function";

  const getIconPath = (pairValue) => {
    const base = String(pairValue || "").split(/[_/]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  };

  /* =========================================================
     4. CORE ACTIONS
     ========================================================= */

  // A. تحديث واجهة الزوج (Pair Sync)
  function syncPairUI() {
    if (!dom.pairSelect) return;
    const { base, quote } = getPairParts();

    // تحديث الأيقونة
    if (dom.tradeBaseIcon) {
      dom.tradeBaseIcon.hidden = false;
      dom.tradeBaseIcon.onload = () => { dom.tradeBaseIcon.hidden = false; };
      dom.tradeBaseIcon.onerror = () => { dom.tradeBaseIcon.hidden = true; };
      dom.tradeBaseIcon.src = getIconPath(dom.pairSelect.value);
      dom.tradeBaseIcon.alt = base;
    }

    // تحديث الرموز النصية
    const symbolMap = {
      "bxBaseSymbol": base,
      "tradeQuantityUnit": base,
      "bxQuoteSymbol": quote,
      "bxTotalSymbol": quote,
      "tradeTotalUnit": quote
    };
    
    Object.entries(symbolMap).forEach(([id, text]) => {
      const el = byId(id);
      if (el) el.textContent = text;
    });

    // تحديث العناوين
    const pairText = `${base}/${quote}`;
    if (dom.marketPair) dom.marketPair.textContent = pairText;
    if (dom.tradeTitle) {
      dom.tradeTitle.textContent = `${base}${quote} ${state.mode === "futures" ? "Perpetual" : "Spot"}`;
    }
    if (dom.tradeContractLabel) {
      dom.tradeContractLabel.textContent = state.mode === "futures" ? "Perpetual" : "Spot";
    }

    syncTotal();
    updateRequiredMargin();
  }

  // B. حساب الإجمالي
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

  // C. حساب الهامش المطلوب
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

  // D. تحديث الأزرار (بناءً على جاهزية المحرك)
  function refreshActionButtons() {
    const ready = isEngineReady();
    const reason = state.mode === "futures"
      ? "Futures execution engine is not connected yet."
      : "Spot execution engine is not connected yet.";

    [dom.actionBuyBtn, dom.actionSellBtn].forEach((btn) => {
      if (!btn) return;
      btn.disabled = !ready || state.isSubmitting;
      btn.title = ready ? "" : reason;
      btn.setAttribute("aria-disabled", String(!ready || state.isSubmitting));
    });
  }

  // E. تغيير اتجاه التداول (Side)
  function setSide(side) {
    state.side = side === "sell" ? "sell" : "buy";
    const isBuy = state.side === "buy";

    const buyTab = byId("buyTab");
    const sellTab = byId("sellTab");

    // تحديث التبويبات العلوية
    buyTab?.classList.toggle("buy-active", isBuy);
    sellTab?.classList.toggle("sell-active", !isBuy);
    buyTab?.classList.toggle("active", isBuy);
    sellTab?.classList.toggle("active", !isBuy);
    
    buyTab?.setAttribute("aria-selected", String(isBuy));
    sellTab?.setAttribute("aria-selected", String(!isBuy));

    // الأزرار السفلية تبقى ثابتة الوظيفة (واحدة للشراء والأخرى للبيع)
    // لا نقوم بتغيير النصوص هنا لتجنب الارتباك
  }

  // F. تغيير نوع السوق (Mode)
  function setMode(mode) {
    state.mode = mode === "spot" ? "spot" : "futures";

    // تحديث التبويبات العلوية
    document.querySelectorAll("[data-bx-trade-mode]").forEach((btn) => {
      const active = btn.dataset.bxTradeMode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // تحديث تبويبات السوق الجانبية
    document.querySelectorAll("[data-bx-market-mode]").forEach((btn) => {
      const active = btn.dataset.bxMarketMode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (window.MARKET) window.MARKET.marketMode = state.mode;

    // إخفاء/إظهار الرافعة المالية
    if (dom.modeControls) {
      dom.modeControls.hidden = state.mode === "spot";
    }

    syncPairUI();
    refreshActionButtons();
  }

  // G. تطبيق النسبة المئوية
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

  // H. إرسال الطلب
  async function submitOrder(side) {
    if (state.isSubmitting) return;
    const engine = getEngine();
    if (typeof engine?.submitOrder !== "function") {
      refreshActionButtons();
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
      amount: num(dom.amountInput?.value),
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
      }
    } catch (err) {
      console.error("[BLOXIO TRADE] submitOrder failed", err);
    } finally {
      state.isSubmitting = false;
      refreshActionButtons();
    }
  }

  /* =========================================================
     5. EVENT BINDINGS
     ========================================================= */

  // A. التبويبات (Side)
  byId("buyTab")?.addEventListener("click", () => setSide("buy"));
  byId("sellTab")?.addEventListener("click", () => setSide("sell"));

  // B. حقول الإدخال
  [dom.priceInput, dom.amountInput].forEach((input) => {
    input?.addEventListener("input", () => {
      syncTotal();
      updateRequiredMargin();
    });
  });

  // C. زر BBO
  byId("tradeBboBtn")?.addEventListener("click", () => {
    const value = getMarketPrice();
    if (value && dom.priceInput) {
      dom.priceInput.value = String(value);
      syncTotal();
      updateRequiredMargin();
    }
  });

  // D. شريط النسبة المئوية
  dom.percentInput?.addEventListener("input", () => {
    const pct = num(dom.percentInput.value);
    if (dom.percentOutput) dom.percentOutput.textContent = `${pct}%`;
    dom.percentInput.style.setProperty("--trade-progress", `${pct}%`);
    applyPercentToAmount(pct);
  });

  // E. نوع الطلب
  dom.orderTypeSel?.addEventListener("change", (e) => {
    const isMarket = e.target.value === "market";
    if (dom.priceInput) {
      dom.priceInput.disabled = isMarket;
      if (isMarket && getMarketPrice()) dom.priceInput.value = String(getMarketPrice());
    }
    syncTotal();
    updateRequiredMargin();
  });

  // F. تغيير الزوج
  dom.pairSelect?.addEventListener("change", () => {
    syncPairUI();
    if (window.MARKET?.connectPair) window.MARKET.connectPair(dom.pairSelect.value);
  });

  // G. أحداث خارجية (السوق)
  document.addEventListener("bloxio:market-pair-changed", (e) => {
    const nextPair = e.detail?.pair || window.MARKET?.pair;
    if (!dom.pairSelect || !nextPair) return;
    const exists = [...dom.pairSelect.options].some((opt) => opt.value === nextPair);
    if (exists) {
      dom.pairSelect.value = nextPair;
      syncPairUI();
    }
  });

  document.addEventListener("bloxio:market-price", () => {
    const price = getMarketPrice();
    if (!price) return;
    
    // تحديث سعر العلامة
    if (dom.tradeMarkPrice) dom.tradeMarkPrice.textContent = formatNum(price);
    
    // تحديث حقل السعر دائماً (حتى لو كان Limit) لضمان بقائه محدثاً
    // ما لم يكن المستخدم قد أدخل قيمة يدوياً للتو (يمكن تتبع ذلك، لكن كحل بسيط نحدثه)
    if (dom.priceInput && !dom.priceInput.disabled) {
       dom.priceInput.value = String(price);
       syncTotal();
       updateRequiredMargin();
    }
  });

  // H. تغيير نوع السوق (Mode)
  document.querySelectorAll("[data-bx-trade-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.bxTradeMode;
      if (["futures", "spot"].includes(mode)) setMode(mode);
    });
  });

  // I. تبديل العرض (View)
  document.querySelectorAll("[data-trade-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-trade-view]").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      const isChart = btn.dataset.tradeView === "chart";
      byId("tradeChartPanel")?.toggleAttribute("hidden", !isChart);
      byId("tradeRecentPanel")?.toggleAttribute("hidden", isChart);
    });
  });

  // J. تبويبات المحتوى
  document.querySelectorAll("[data-trade-content]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-trade-content]").forEach(b => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      const tab = btn.dataset.tradeContent;
      byId("tradeRecentPanel")?.toggleAttribute("hidden", tab !== "recent");
      byId("tradeChartPanel")?.toggleAttribute("hidden", tab !== "chart");
      byId("tradeInfoPanel")?.toggleAttribute("hidden", tab !== "info");
    });
  });

  // K. الرافعة المالية والهامش
  dom.leverageSel?.addEventListener("change", () => {
    updateRequiredMargin();
    const pct = num(dom.percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
    
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setLeverage && isEngineReady()) {
      engine.setLeverage(num(dom.leverageSel.value));
    }
  });

  dom.marginModeSel?.addEventListener("change", () => {
    const mode = dom.marginModeSel.value || "isolated";
    if (dom.riskBadge) dom.riskBadge.textContent = mode === "cross" ? "Cross" : "Isolated";
    
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setMarginMode && isEngineReady()) {
      engine.setMarginMode(mode);
    }
  });

  // L. أزرار الإرسال
  dom.actionBuyBtn?.addEventListener("click", () => submitOrder("buy"));
  dom.actionSellBtn?.addEventListener("click", () => submitOrder("sell"));

  // M. تحديثات الرصيد
  document.addEventListener("bloxio:spot-balance", (e) => {
    const data = e.detail?.balance;
    if (!data || !dom.bxTradeAvailable) return;
    const amount = window.BLOXIO_SPOT?.getAvailableBalance?.(data);
    dom.bxTradeAvailable.textContent = amount > 0 ? formatNum(amount, 8) : "—";
  });

  document.addEventListener("bloxio:futures-balance", (e) => {
    const data = e.detail?.balance;
    if (!data || !dom.bxTradeAvailable) return;
    const amount = window.BLOXIO_FUTURES?.getAvailableBalance?.(data);
    dom.bxTradeAvailable.textContent = amount > 0 ? formatNum(amount, 8) : "—";
  });

  // N. أحداث إضافية
  document.addEventListener("bloxio:futures-funding", (e) => {
    const funding = e.detail?.funding;
    if (!funding) return;
    const rate = num(funding.rate ?? funding.fundingRate);
    const el = byId("tradeFundingRate");
    if (el) el.textContent = rate !== 0 ? `${(rate * 100).toFixed(4)}%` : "—";
  });

  document.addEventListener("bloxio:futures-open-interest", (e) => {
    const oi = num(e.detail?.openInterest);
    const el = byId("tradeOpenInterest");
    if (el) el.textContent = oi > 0 ? formatNum(oi, 2) : "—";
  });

  /* =========================================================
     6. INITIALIZATION
     ========================================================= */
  function init() {
    syncPairUI();
    setSide("buy");
    setMode("futures");
    
    if (dom.percentOutput) dom.percentOutput.textContent = "0%";

    const initialPrice = getMarketPrice();
    if (initialPrice && dom.tradeMarkPrice) {
      dom.tradeMarkPrice.textContent = formatNum(initialPrice);
    }

    // إعادة المحاولة لفحص جاهزية المحرك
    let retries = 0;
    const retryTimer = setInterval(() => {
      refreshActionButtons();
      if (isEngineReady() || ++retries > 20) clearInterval(retryTimer);
    }, 250);

    console.log("[BLOXIO TRADE] READY");
  }

  init();
})();
