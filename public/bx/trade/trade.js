/* =========================================================
   BLOXIO TRADE — UI controller
   public/bx/trade.js
   - Integrates with window.BLOXIO_SPOT and window.BLOXIO_FUTURES
   - Handles side, mode, order type, price/amount/total, margin
   - Percent slider, BBO, market price sync, pair switching
========================================================= */
"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.body;
  if (!root || root.dataset.page !== "trade" || window.__BLOXIO_TRADE_TERMINAL__) return;
  window.__BLOXIO_TRADE_TERMINAL__ = true;

  /* ---------- DOM refs ---------- */
  const pairSelect     = $("tradePairSelect");
  const priceInput     = $("orderPrice");
  const amountInput    = $("orderAmount");
  const totalInput     = $("orderTotal");
  const percentInput   = $("bxTradePercent");
  const actionButton   = $("actionBtn");
  const actionSellBtn  = $("actionSellBtn");
  const orderTypeSel   = $("bxOrderType");
  const leverageSel    = $("bxLeverage");
  const marginModeSel  = $("bxMarginMode");
  const riskBadge      = $("bxRiskMode");

  /* ---------- state ---------- */
  let orderSide = "buy";
  let tradeMode = "futures"; // "futures" | "spot"

  /* ---------- helpers ---------- */
  const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const format = (value, digits = 8) =>
    number(value).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    });

  const pairParts = () => {
    const parts = String(pairSelect?.value || "BTC_USDT").split(/[_/]/);
    return [parts[0] || "BTC", parts[1] || "USDT"];
  };

  const marketPrice = () => {
    const value = Number(window.MARKET?.price);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };

  const iconPath = (pair) => {
    const base = String(pair || "").split(/[_/]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  };

  const getEngine = () => tradeMode === "futures" ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;

  const engineReady = () => {
    const engine = getEngine();
    return typeof engine?.submitOrder === "function";
  };

  /* ---------- pair sync ---------- */
  function syncPair() {
    if (!pairSelect) return;
    const [base = "BTC", quote = "USDT"] = pairParts();

    const icon = $("tradeBaseIcon");
    if (icon) {
      icon.hidden = false;
      icon.onload  = () => { icon.hidden = false; };
      icon.onerror = () => { icon.hidden = true; };
      icon.src = iconPath(pairSelect.value);
      icon.alt = base;
    }

    [
      ["bxBaseSymbol", base], ["tradeQuantityUnit", base],
      ["bxQuoteSymbol", quote], ["bxTotalSymbol", quote], ["tradeTotalUnit", quote],
    ].forEach(([id, value]) => {
      const node = $(id);
      if (node) node.textContent = value;
    });

    const pairText = `${base}/${quote}`;
    if ($("marketPair")) $("marketPair").textContent = pairText;
    if ($("tradeTitle")) {
      $("tradeTitle").textContent =
        `${base}${quote} ${tradeMode === "futures" ? "Perpetual" : "Spot"}`;
    }
    if ($("tradeContractLabel")) {
      $("tradeContractLabel").textContent = tradeMode === "futures" ? "Perpetual" : "Spot";
    }
    syncTotal();
    updateRequiredMargin();
  }

  /* ---------- total / margin ---------- */
  function syncTotal() {
    if (!priceInput || !amountInput || !totalInput) return;
    const price = number(priceInput.value);
    const amount = number(amountInput.value);
    totalInput.value = price > 0 && amount > 0
      ? (price * amount).toFixed(8).replace(/0+$/, "").replace(/\.$/, "")
      : "";
  }

  function updateRequiredMargin() {
    if (tradeMode !== "futures") {
      if ($("tradeRequiredMargin")) $("tradeRequiredMargin").textContent = "—";
      return;
    }
    const amount = number(amountInput?.value);
    const price = number(priceInput?.value) || marketPrice();
    const leverage = number(leverageSel?.value) || 1;
    const margin = amount > 0 && price > 0 ? (amount * price) / leverage : 0;
    if ($("tradeRequiredMargin")) {
      $("tradeRequiredMargin").textContent = margin > 0
        ? `${format(margin, 2)} USDT`
        : "—";
    }
  }

  /* ---------- side ---------- */
  function setSide(side) {
    orderSide = side === "sell" ? "sell" : "buy";
    const buy  = $("buyTab");
    const sell = $("sellTab");
    const isBuy = orderSide === "buy";

    buy?.classList.toggle("buy-active",  isBuy);
    sell?.classList.toggle("sell-active", !isBuy);
    buy?.classList.toggle("active",  isBuy);
    sell?.classList.toggle("active", !isBuy);
    buy?.setAttribute("aria-pressed",  String(isBuy));
    sell?.setAttribute("aria-selected", String(isBuy));
    sell?.setAttribute("aria-pressed", String(!isBuy));
    sell?.setAttribute("aria-selected", String(!isBuy));

    if (actionButton)  actionButton.textContent  = isBuy ? "Buy / Long" : "Sell / Short";
    if (actionSellBtn) actionSellBtn.textContent = isBuy ? "Sell / Short" : "Buy / Long";

    refreshActionButtons();
  }

  /* ---------- engine readiness ---------- */
  function refreshActionButtons() {
    const ready = engineReady();
    const reason = tradeMode === "futures"
      ? "Futures execution engine is not connected yet."
      : "Spot execution engine is not connected yet.";

    [actionButton, actionSellBtn].forEach((btn) => {
      if (!btn) return;
      btn.disabled = !ready;
      btn.title = ready ? "" : reason;
      btn.setAttribute("aria-disabled", String(!ready));
    });
  }

  /* ---------- active group ---------- */
  function setActiveGroup(selector, activeElement) {
    document.querySelectorAll(selector).forEach((element) => {
      const active = element === activeElement;
      element.classList.toggle("active", active);
      if (element.hasAttribute("aria-selected")) element.setAttribute("aria-selected", String(active));
      if (element.hasAttribute("aria-pressed"))  element.setAttribute("aria-pressed",  String(active));
    });
  }

  /* ---------- percent slider ---------- */
  function applyPercentToAmount(pct) {
    if (pct <= 0) return;
    const available = number(window.BLOXIO_AVAILABLE_BALANCE);
    const leverage = tradeMode === "futures" ? (number(leverageSel?.value) || 1) : 1;
    const price = number(priceInput?.value) || marketPrice();
    if (available <= 0 || price <= 0) {
      // No trusted balance yet — leave amount untouched.
      return;
    }
    const amount = (available * (pct / 100) * leverage) / price;
    if (amountInput) {
      amountInput.value = amount.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
    }
    syncTotal();
    updateRequiredMargin();
  }

  /* ---------- submit ---------- */
  async function submitOrder(side) {
    const engine = getEngine();
    if (typeof engine?.submitOrder !== "function") {
      refreshActionButtons();
      return;
    }
    const isFutures = tradeMode === "futures";
    const payload = {
      pair: pairSelect?.value || "BTC_USDT",
      side,
      type: orderTypeSel?.value || "limit",
      timeInForce: $("bxTimeInForce")?.value || "GTC",
      price: number(priceInput?.value),
      amount: number(amountInput?.value),
    };
    if (isFutures) {
      payload.leverage   = number(leverageSel?.value) || 1;
      payload.marginMode = marginModeSel?.value || "isolated";
    }
    try {
      const result = await engine.submitOrder(payload);
      if (result?.ok) {
        if (amountInput) amountInput.value = "";
        syncTotal();
        updateRequiredMargin();
      }
    } catch (err) {
      console.error("[BLOXIO TRADE] submitOrder failed", err);
    }
  }

  /* ---------- mode switch ---------- */
  function setMode(mode) {
    tradeMode = mode === "spot" ? "spot" : "futures";
    document.querySelectorAll("[data-bx-trade-mode]").forEach((btn) => {
      const active = btn.dataset.bxTradeMode === tradeMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // Keep sidebar Spot/Futures tabs in sync.
    document.querySelectorAll("[data-bx-market-mode]").forEach((btn) => {
      const active = btn.dataset.bxMarketMode === tradeMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (window.MARKET) window.MARKET.marketMode = tradeMode;

    // Update leverage visibility (Spot has no leverage).
    const modeControls = document.querySelector(".trade-mode-controls");
    if (modeControls) modeControls.hidden = tradeMode === "spot";

    syncPair();
    refreshActionButtons();
  }

  /* ---------- bind: side tabs ---------- */
  $("buyTab")?.addEventListener("click",  () => setSide("buy"));
  $("sellTab")?.addEventListener("click", () => setSide("sell"));

  /* ---------- bind: price / amount ---------- */
  [priceInput, amountInput].forEach((input) => {
    input?.addEventListener("input", () => {
      syncTotal();
      updateRequiredMargin();
    });
  });

  /* ---------- bind: BBO ---------- */
  $("tradeBboBtn")?.addEventListener("click", () => {
    const value = marketPrice();
    if (value && priceInput) {
      priceInput.value = String(value);
      syncTotal();
      updateRequiredMargin();
    }
  });

  /* ---------- bind: percent slider ---------- */
  percentInput?.addEventListener("input", () => {
    const pct = number(percentInput.value);
    const output = $("tradePercentOutput");
    if (output) output.textContent = `${pct}%`;
    percentInput.style.setProperty("--trade-progress", `${pct}%`);
    applyPercentToAmount(pct);
  });

  /* ---------- bind: order type ---------- */
  orderTypeSel?.addEventListener("change", (event) => {
    const isMarket = event.target.value === "market";
    if (priceInput) {
      priceInput.disabled = isMarket;
      if (isMarket && marketPrice()) priceInput.value = String(marketPrice());
    }
    syncTotal();
    updateRequiredMargin();
  });

  /* ---------- bind: pair ---------- */
  pairSelect?.addEventListener("change", () => {
    syncPair();
    if (window.MARKET?.connectPair) window.MARKET.connectPair(pairSelect.value);
  });

  /* ---------- external pair changes ---------- */
  document.addEventListener("bloxio:market-pair-changed", (event) => {
    const nextPair = event.detail?.pair || window.MARKET?.pair;
    if (!pairSelect || !nextPair) return;
    const exists = [...pairSelect.options].some((option) => option.value === nextPair);
    if (exists) {
      pairSelect.value = nextPair;
      syncPair();
    }
  });

  /* ---------- external price ticks ---------- */
  document.addEventListener("bloxio:market-price", () => {
    const price = marketPrice();
    if (!price) return;
    if ($("tradeMarkPrice")) {
      $("tradeMarkPrice").textContent = format(price);
    }
    if (orderTypeSel?.value === "market" && priceInput) {
      priceInput.value = String(price);
      syncTotal();
      updateRequiredMargin();
    }
  });

  /* ---------- bind: trade mode tabs ---------- */
  document.querySelectorAll("[data-bx-trade-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      const mode = button.dataset.bxTradeMode;
      if (!["futures", "spot"].includes(mode)) return;
      setMode(mode);
    });
  });

  /* ---------- bind: view toggle ---------- */
  document.querySelectorAll("[data-trade-view]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-trade-view]", button);
      const chart = button.dataset.tradeView === "chart";
      $("tradeChartPanel")?.toggleAttribute("hidden", !chart);
      $("tradeRecentPanel")?.toggleAttribute("hidden", chart);
    });
  });

  /* ---------- bind: content tabs ---------- */
  document.querySelectorAll("[data-trade-content]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-trade-content]", button);
      const tab = button.dataset.tradeContent;
      $("tradeRecentPanel")?.toggleAttribute("hidden", tab !== "recent");
      $("tradeChartPanel")?.toggleAttribute("hidden", tab !== "chart");
      $("tradeInfoPanel")?.toggleAttribute("hidden", tab !== "info");
    });
  });

  /* ---------- bind: misc tab groups ---------- */
  document.querySelectorAll("[data-tf]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-tf]", button));
  });
  document.querySelectorAll("[data-market-category]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-market-category]", button));
  });
  document.querySelectorAll("[data-trade-panel]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-trade-panel]", button));
  });

  /* ---------- bind: market search ---------- */
  $("marketSearch")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    document.querySelectorAll("#marketPairAssets [role='listitem']").forEach((row) => {
      row.hidden = query !== "" && !row.textContent.toLowerCase().includes(query);
    });
  });

  /* ---------- bind: leverage / margin mode ---------- */
  leverageSel?.addEventListener("change", () => {
    updateRequiredMargin();
    const pct = number(percentInput?.value);
    if (pct > 0) applyPercentToAmount(pct);
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setLeverage && engineReady()) {
      engine.setLeverage(number(leverageSel.value));
    }
  });

  marginModeSel?.addEventListener("change", () => {
    const mode = marginModeSel.value || "isolated";
    if (riskBadge) riskBadge.textContent = mode === "cross" ? "Cross" : "Isolated";
    const engine = window.BLOXIO_FUTURES;
    if (engine?.setMarginMode && engineReady()) {
      engine.setMarginMode(mode);
    }
  });

  /* ---------- bind: submit ---------- */
  actionButton?.addEventListener("click",  () => submitOrder("buy"));
  actionSellBtn?.addEventListener("click", () => submitOrder("sell"));

  /* ---------- bind: balance updates ---------- */
  document.addEventListener("bloxio:spot-balance", (event) => {
    const data = event.detail?.balance;
    if (!data) return;
    if ($("bxTradeAvailable")) {
      const amount = window.BLOXIO_SPOT?.getAvailableBalance?.(data);
      $("bxTradeAvailable").textContent = amount > 0
        ? `${format(amount, 8)}`
        : "—";
    }
  });

  document.addEventListener("bloxio:futures-balance", (event) => {
    const data = event.detail?.balance;
    if (!data) return;
    if ($("bxTradeAvailable")) {
      const amount = window.BLOXIO_FUTURES?.getAvailableBalance?.(data);
      $("bxTradeAvailable").textContent = amount > 0
        ? `${format(amount, 8)}`
        : "—";
    }
  });

  document.addEventListener("bloxio:futures-funding", (event) => {
    const funding = event.detail?.funding;
    if (!funding) return;
    if ($("tradeFundingRate")) {
      const rate = number(funding.rate ?? funding.fundingRate);
      $("tradeFundingRate").textContent = rate !== 0
        ? `${(rate * 100).toFixed(4)}%`
        : "—";
    }
  });

  document.addEventListener("bloxio:futures-open-interest", (event) => {
    const oi = number(event.detail?.openInterest);
    if ($("tradeOpenInterest")) {
      $("tradeOpenInterest").textContent = oi > 0 ? format(oi, 2) : "—";
    }
  });

  document.addEventListener("bloxio:futures-positions", (event) => {
    const positions = event.detail?.positions || [];
    const empty = $("tradeActivityEmpty");
    if (empty) empty.hidden = positions.length > 0;
  });

  document.addEventListener("bloxio:futures-orders", (event) => {
    const orders = event.detail?.orders || [];
    const empty = $("tradeActivityEmpty");
    if (empty && tradeMode === "futures") empty.hidden = orders.length > 0;
  });

  /* ---------- engine availability retry ---------- */
  let retries = 0;
  const retryTimer = setInterval(() => {
    refreshActionButtons();
    if (engineReady() || ++retries > 20) clearInterval(retryTimer);
  }, 250);

  /* ---------- init ---------- */
  syncPair();
  setSide("buy");
  setMode(tradeMode);
  if ($("tradePercentOutput")) $("tradePercentOutput").textContent = "0%";

  const initialPrice = marketPrice();
  if (initialPrice && $("tradeMarkPrice")) {
    $("tradeMarkPrice").textContent = format(initialPrice);
  }

  console.log("[BLOXIO TRADE] READY");
})();
