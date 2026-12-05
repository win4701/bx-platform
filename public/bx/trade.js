/* BLOXIO TRADE — lightweight UI controller (fixed) */
"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.body;
  if (!root || root.dataset.page !== "trade" || window.__BLOXIO_TRADE_TERMINAL__) return;
  window.__BLOXIO_TRADE_TERMINAL__ = true;

  const pairSelect   = $("tradePairSelect");
  const priceInput   = $("orderPrice");
  const amountInput  = $("orderAmount");
  const totalInput   = $("orderTotal");
  const percentInput = $("bxTradePercent");
  const actionButton = $("actionBtn");
  const sellButton   = $("actionSellBtn");

  let orderSide  = "buy";
  let tradeMode  = "futures";

  /* ---------- helpers ---------- */
  const pairParts = () => {
    const parts = String(pairSelect?.value || "BTC_USDT").split(/[_/]/);
    return [parts[0] || "BTC", parts[1] || "USDT"];
  };

  function iconPath(pair) {
    const base = String(pair || "").split(/[_/]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  }

  function marketPrice() {
    const value = Number(window.MARKET?.price);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function fmt(value) {
    if (!Number.isFinite(value) || value <= 0) return "";
    return value.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
  }

  /* ---------- pair ---------- */
  function syncPair() {
    if (!pairSelect) return;
    const [base = "BTC", quote = "USDT"] = pairParts();
    const icon = $("tradeBaseIcon");
    if (icon) {
      icon.hidden = true; // hide until load succeeds
      icon.onload  = () => { icon.hidden = false; };
      icon.onerror = () => { icon.hidden = true; };
      icon.src = iconPath(pairSelect.value);
      icon.alt = base;
    }
    [
      ["bxBaseSymbol", base], ["tradeQuantityUnit", base],
      ["bxQuoteSymbol", quote], ["bxTotalSymbol", quote], ["tradeTotalUnit", quote],
    ].forEach(([id, value]) => { const node = $(id); if (node) node.textContent = value; });

    const pairText = `${base}/${quote}`;
    if ($("marketPair")) $("marketPair").textContent = pairText;
    if ($("tradeTitle")) {
      $("tradeTitle").textContent =
        `${pairText} ${tradeMode === "futures" ? "Perpetual" : "Spot"}`;
    }
    syncTotal();
  }

  /* ---------- total ---------- */
  function syncTotal() {
    if (!priceInput || !amountInput || !totalInput) return;
    const price  = Number(priceInput.value);
    const amount = Number(amountInput.value);
    totalInput.value = price > 0 && amount > 0 ? fmt(price * amount) : "";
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
    sell?.setAttribute("aria-pressed", String(!isBuy));

    // Both buttons share the same side state.
    if (actionButton) actionButton.dataset.side = orderSide;
    if (sellButton)   sellButton.dataset.side   = orderSide;

    // Update button labels so the user always sees the active side.
    if (actionButton) actionButton.textContent = isBuy ? "Buy / Long" : "Sell / Short";

    refreshExecutionState();
  }

  /* ---------- execution availability ---------- */
  function activeEngine() {
    return tradeMode === "futures" ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;
  }

  function refreshExecutionState() {
    const engine = activeEngine();
    const ready  = typeof engine?.submitOrder === "function";
    const reason = `${tradeMode === "futures" ? "Futures" : "Spot"} execution is not connected yet.`;

    [actionButton, sellButton].forEach((btn) => {
      if (!btn) return;
      btn.disabled = !ready;
      btn.title    = ready ? "" : reason;
    });
  }

  /* ---------- active group helper ---------- */
  function setActiveGroup(selector, activeElement) {
    document.querySelectorAll(selector).forEach((element) => {
      const active = element === activeElement;
      element.classList.toggle("active", active);
      if (element.hasAttribute("aria-selected")) element.setAttribute("aria-selected", String(active));
      if (element.hasAttribute("aria-pressed"))  element.setAttribute("aria-pressed",  String(active));
    });
  }

  /* ---------- side tabs ---------- */
  $("buyTab") ?.addEventListener("click", () => setSide("buy"));
  $("sellTab")?.addEventListener("click", () => setSide("sell"));

  /* ---------- price/amount → total ---------- */
  [priceInput, amountInput].forEach((input) => {
    input?.addEventListener("input", syncTotal);
  });

  /* ---------- BBO ---------- */
  $("tradeBboBtn")?.addEventListener("click", () => {
    const value = marketPrice();
    if (value && priceInput) {
      priceInput.value = String(value);
      syncTotal();
    }
  });

  /* ---------- percent slider ---------- */
  percentInput?.addEventListener("input", () => {
    const pct = Number(percentInput.value) || 0;
    const out = $("tradePercentOutput");
    if (out) out.textContent = `${pct}%`;
    percentInput.style.setProperty("--trade-progress", `${pct}%`);
    applyPercentToAmount(pct);
  });

  /* Fill quantity based on available balance when known; otherwise leave intact. */
  function applyPercentToAmount(pct) {
    if (!amountInput || pct <= 0) return;
    const available = Number(window.BLOXIO_AVAILABLE_BALANCE);
    const price     = Number(priceInput?.value) || marketPrice();
    if (!Number.isFinite(available) || available <= 0 || price <= 0) return;

    const amount = (available * (pct / 100)) / price;
    amountInput.value = fmt(amount);
    syncTotal();
  }

  /* ---------- order type ---------- */
  $("bxOrderType")?.addEventListener("change", (event) => {
    const isMarket = event.target.value === "market";
    if (priceInput) {
      priceInput.disabled = isMarket;
      if (isMarket) {
        const value = marketPrice();
        if (value) priceInput.value = String(value);
      }
    }
    syncTotal();
  });

  /* ---------- pair change ---------- */
  pairSelect?.addEventListener("change", () => {
    syncPair();
    if (window.MARKET?.connectPair) window.MARKET.connectPair(pairSelect.value);
  });

  document.addEventListener("bloxio:market-pair-changed", (event) => {
    const nextPair = event.detail?.pair || window.MARKET?.pair;
    if (pairSelect && nextPair && [...pairSelect.options].some((o) => o.value === nextPair)) {
      pairSelect.value = nextPair;
      syncPair();
    }
  });

  /* ---------- market price ---------- */
  document.addEventListener("bloxio:market-price", () => {
    const price = marketPrice();
    if (!price) return;
    if ($("tradeMarkPrice")) {
      $("tradeMarkPrice").textContent =
        price.toLocaleString(undefined, { maximumFractionDigits: 8 });
    }
    if ($("bxOrderType")?.value === "market" && priceInput) {
      priceInput.value = String(price);
      syncTotal();
    }
  });

  /* ---------- trade mode (Futures / Spot) ---------- */
  document.querySelectorAll("[data-bx-trade-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-bx-trade-mode]", button);
      tradeMode = button.dataset.bxTradeMode === "spot" ? "spot" : "futures";

      const isFutures = tradeMode === "futures";
      if ($("tradeContractLabel")) {
        $("tradeContractLabel").textContent = isFutures ? "Futures" : "Spot";
      }
      if ($("tradeTitle")) {
        const [base, quote] = pairParts();
        $("tradeTitle").textContent = `${base}/${quote} ${isFutures ? "Perpetual" : "Spot"}`;
      }
      refreshExecutionState();
    });
  });

  /* ---------- product tabs (Onchain, etc.) — visual only ---------- */
  document.querySelectorAll("[data-trade-product]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-trade-product]", button);
    });
  });

  /* ---------- unified panel switcher ----------
     data-trade-view and data-trade-content both target the same panels.
     Keep a single source of truth to avoid conflicts. */
  const PANEL_IDS = {
    recent: "tradeRecentPanel",
    chart:  "tradeChartPanel",
    info:   "tradeInfoPanel",
    trade:  "tradeRecentPanel", // "Trade" view shows the recent trades panel
  };

  function showPanel(name) {
    const target = PANEL_IDS[name];
    if (!target) return;
    ["tradeRecentPanel", "tradeChartPanel", "tradeInfoPanel"].forEach((id) => {
      const node = $(id);
      if (node) node.hidden = id !== target;
    });
    // Mirror active state on both tab groups.
    document.querySelectorAll("[data-trade-view]").forEach((btn) => {
      const active = btn.dataset.tradeView === name;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-trade-content]").forEach((btn) => {
      const active = btn.dataset.tradeContent === name;
      btn.classList.toggle("active", active);
      if (btn.hasAttribute("aria-selected")) btn.setAttribute("aria-selected", String(active));
    });
  }

  document.querySelectorAll("[data-trade-view]").forEach((button) => {
    button.addEventListener("click", () => showPanel(button.dataset.tradeView));
  });
  document.querySelectorAll("[data-trade-content]").forEach((button) => {
    button.addEventListener("click", () => showPanel(button.dataset.tradeContent));
  });

  /* ---------- misc tab groups ---------- */
  document.querySelectorAll("[data-tf]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-tf]", button));
  });
  document.querySelectorAll("[data-market-category]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-market-category]", button));
  });
  document.querySelectorAll("[data-trade-panel]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-trade-panel]", button));
  });

  /* ---------- market search ---------- */
  $("marketSearch")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    document.querySelectorAll("#marketPairAssets [role='listitem']").forEach((row) => {
      row.hidden = query !== "" && !row.textContent.toLowerCase().includes(query);
    });
  });

  /* ---------- order book labels ---------- */
  function syncOrderBookLabels() {
    const grid = $("orderBookGrid");
    if (!grid) return;
    const [base, quote] = pairParts();
    const heading = grid.querySelector(".orderbook-heading");
    if (!heading) return;
    const labels = heading.querySelectorAll("span");
    const next = [`Price (${quote})`, `Amount (${base})`, `Total (${quote})`];
    if (labels.length >= 3) {
      next.forEach((text, i) => {
        if (labels[i].textContent !== text) labels[i].textContent = text;
      });
    }
  }

  const orderBookGrid = $("orderBookGrid");
  if (orderBookGrid && "MutationObserver" in window) {
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => { scheduled = false; syncOrderBookLabels(); });
    });
    observer.observe(orderBookGrid, { childList: true, subtree: true });
    syncOrderBookLabels();
  }

  /* ---------- submit handlers ----------
     Both buttons route to the active engine's submitOrder.
     The engine is responsible for validation, auth and risk checks. */
  function submitCurrentOrder(side) {
    const engine = activeEngine();
    if (typeof engine?.submitOrder !== "function") {
      refreshExecutionState();
      return;
    }
    const payload = {
      pair:      pairSelect?.value || "BTC_USDT",
      side,
      mode:      tradeMode,
      type:      $("bxOrderType")?.value     || "limit",
      tif:       $("bxTimeInForce")?.value   || "GTC",
      price:     Number(priceInput?.value)   || 0,
      amount:    Number(amountInput?.value)  || 0,
      total:     Number(totalInput?.value)   || 0,
      leverage:  $("bxLeverage")?.value      || "1",
      margin:    $("bxMarginMode")?.value    || "isolated",
    };
    try {
      engine.submitOrder(payload);
    } catch (err) {
      console.error("[BLOXIO TRADE] submitOrder failed", err);
    }
  }

  actionButton?.addEventListener("click", () => submitCurrentOrder("buy"));
  sellButton  ?.addEventListener("click", () => submitCurrentOrder("sell"));

  /* ---------- retry engine detection ----------
     Engines may load after this script. Re-check periodically for a short
     window so the buttons enable as soon as the engine is ready. */
  let retries = 0;
  const retryTimer = setInterval(() => {
    refreshExecutionState();
    if (typeof activeEngine()?.submitOrder === "function" || ++retries > 20) {
      clearInterval(retryTimer);
    }
  }, 250);

  /* ---------- init ---------- */
  syncPair();
  setSide("buy");
  if ($("tradePercentOutput")) $("tradePercentOutput").textContent = "0%";

  const initialPrice = marketPrice();
  if (initialPrice && $("tradeMarkPrice")) {
    $("tradeMarkPrice").textContent =
      initialPrice.toLocaleString(undefined, { maximumFractionDigits: 8 });
  }
})();
