/* BLOXIO TRADE — lightweight UI controller */
"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.body;
  if (!root || root.dataset.page !== "trade" || window.__BLOXIO_TRADE_TERMINAL__) return;
  window.__BLOXIO_TRADE_TERMINAL__ = true;

  const pairSelect = $("tradePairSelect");
  const priceInput = $("orderPrice");
  const amountInput = $("orderAmount");
  const totalInput = $("orderTotal");
  const percentInput = $("bxTradePercent");
  const actionButton = $("actionBtn");
  let orderSide = "buy";
  let tradeMode = "futures";

  const pairParts = () => {
    const parts = String(pairSelect?.value || "BTC_USDT").split(/[_/]/);
    return [parts[0] || "BTC", parts[1] || "USDT"];
  };

  function iconPath(pair) {
    const base = String(pair || "").split(/[_/]/)[0].toLowerCase();
    return `/assets/images/coins/${base}.png`;
  }

  function syncPair() {
    if (!pairSelect) return;
    const [base = "BTC", quote = "USDT"] = pairParts();
    const icon = $("tradeBaseIcon");
    if (icon) {
      icon.hidden = false;
      icon.src = iconPath(pairSelect.value);
      icon.alt = base;
      icon.onerror = () => { icon.hidden = true; };
    }
    [["bxBaseSymbol", base], ["tradeQuantityUnit", base],
     ["bxQuoteSymbol", quote], ["bxTotalSymbol", quote], ["tradeTotalUnit", quote]]
      .forEach(([id, value]) => { const node = $(id); if (node) node.textContent = value; });
    const pairText = `${base}/${quote}`;
    if ($("marketPair")) $("marketPair").textContent = pairText;
    if ($("tradeTitle")) $("tradeTitle").textContent = `${pairText} ${tradeMode === "futures" ? "Perpetual" : "Spot"}`;
    syncTotal();
  }

  function marketPrice() {
    const value = Number(window.MARKET?.price);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function syncTotal() {
    if (!priceInput || !amountInput || !totalInput) return;
    const price = Number(priceInput.value);
    const amount = Number(amountInput.value);
    totalInput.value = price > 0 && amount > 0 ? (price * amount).toFixed(8).replace(/0+$/, "").replace(/\.$/, "") : "";
  }

  function setSide(side) {
    orderSide = side === "sell" ? "sell" : "buy";
    const buy = $("buyTab");
    const sell = $("sellTab");
    buy?.classList.toggle("buy-active", orderSide === "buy");
    sell?.classList.toggle("sell-active", orderSide === "sell");
    buy?.classList.toggle("active", orderSide === "buy");
    sell?.classList.toggle("active", orderSide === "sell");
    buy?.setAttribute("aria-pressed", String(orderSide === "buy"));
    sell?.setAttribute("aria-pressed", String(orderSide === "sell"));
    if (actionButton) actionButton.dataset.side = "buy";
    const sellButton = $("actionSellBtn");
    if (sellButton) sellButton.dataset.side = "sell";
    const activeEngine = tradeMode === "futures"
      ? window.BLOXIO_FUTURES
      : window.BLOXIO_SPOT;
    const canSubmit = typeof activeEngine?.submitOrder === "function";
    if (actionButton) actionButton.disabled = !canSubmit;
    if (sellButton) sellButton.disabled = !canSubmit;
  }

  function setActiveGroup(selector, activeElement) {
    document.querySelectorAll(selector).forEach((element) => {
      const active = element === activeElement;
      element.classList.toggle("active", active);
      if (element.hasAttribute("aria-selected")) element.setAttribute("aria-selected", String(active));
      if (element.hasAttribute("aria-pressed")) element.setAttribute("aria-pressed", String(active));
    });
  }

  $("buyTab")?.addEventListener("click", () => setSide("buy"));
  $("sellTab")?.addEventListener("click", () => setSide("sell"));

  [priceInput, amountInput].forEach((input) => {
    input?.addEventListener("input", syncTotal);
  });

  $("tradeBboBtn")?.addEventListener("click", () => {
    const value = marketPrice();
    if (value && priceInput && !priceInput.disabled) {
      priceInput.value = String(value);
      syncTotal();
    }
  });

  percentInput?.addEventListener("input", () => {
    if ($("tradePercentOutput")) $("tradePercentOutput").value = `${percentInput.value}%`;
    if ($("tradePercentOutput")) $("tradePercentOutput").textContent = `${percentInput.value}%`;
    percentInput.style.setProperty("--trade-progress", `${percentInput.value}%`);
    // Quantity is intentionally not auto-calculated without a trusted available balance.
  });

  $("bxOrderType")?.addEventListener("change", (event) => {
    const isMarket = event.target.value === "market";
    if (priceInput) {
      priceInput.disabled = isMarket;
      if (isMarket && marketPrice()) priceInput.value = String(marketPrice());
    }
    syncTotal();
  });

  pairSelect?.addEventListener("change", () => {
    syncPair();
    if (window.MARKET?.connectPair) window.MARKET.connectPair(pairSelect.value);
  });

  document.addEventListener("bloxio:market-pair-changed", (event) => {
    const nextPair = event.detail?.pair || window.MARKET?.pair;
    if (pairSelect && nextPair && [...pairSelect.options].some((option) => option.value === nextPair)) {
      pairSelect.value = nextPair;
      syncPair();
    }
  });

  document.addEventListener("bloxio:market-price", () => {
    const price = marketPrice();
    if (!price) return;
    if ($("tradeMarkPrice")) $("tradeMarkPrice").textContent = price.toLocaleString(undefined, { maximumFractionDigits: 8 });
    if ($("bxOrderType")?.value === "market" && priceInput) {
      priceInput.value = String(price);
      syncTotal();
    }
  });

  document.querySelectorAll("[data-bx-trade-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-bx-trade-mode]", button);
      const mode = button.dataset.bxTradeMode;
      tradeMode = mode === "spot" ? "spot" : "futures";
      const isFutures = tradeMode === "futures";
      const contract = $("tradeContractLabel");
      if (contract) contract.textContent = isFutures ? "Futures" : "Spot";
      if ($("tradeTitle")) {
        const [base, quote] = pairParts();
        $("tradeTitle").textContent = `${base}/${quote} ${isFutures ? "Perpetual" : "Spot"}`;
      }
      // Futures orders remain disabled until the dedicated futures engine is connected.
      if (actionButton) {
        const engine = isFutures ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;
        const ready = typeof engine?.submitOrder === "function";
        actionButton.disabled = !ready;
        actionButton.title = ready ? "" : `${isFutures ? "Futures" : "Spot"} execution is not connected yet.`;
      }
    });
  });

  document.querySelectorAll("[data-trade-view]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-trade-view]", button);
      const chart = button.dataset.tradeView === "chart";
      $("tradeChartPanel")?.toggleAttribute("hidden", !chart);
      $("tradeRecentPanel")?.toggleAttribute("hidden", chart);
    });
  });

  document.querySelectorAll("[data-trade-content]").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveGroup("[data-trade-content]", button);
      const tab = button.dataset.tradeContent;
      $("tradeRecentPanel")?.toggleAttribute("hidden", tab !== "recent");
      $("tradeChartPanel")?.toggleAttribute("hidden", tab !== "chart");
      $("tradeInfoPanel")?.toggleAttribute("hidden", tab !== "info");
    });
  });

  document.querySelectorAll("[data-tf]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-tf]", button));
  });

  document.querySelectorAll("[data-market-category]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-market-category]", button));
  });

  document.querySelectorAll("[data-trade-panel]").forEach((button) => {
    button.addEventListener("click", () => setActiveGroup("[data-trade-panel]", button));
  });

  $("marketSearch")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    document.querySelectorAll("#marketPairAssets [role='listitem'], #marketPairAssets > *").forEach((row) => {
      row.hidden = query !== "" && !row.textContent.toLowerCase().includes(query);
    });
  });


  function syncOrderBookLabels() {
    const grid = $("orderBookGrid");
    if (!grid) return;
    const [base, quote] = pairParts();
    const heading = grid.querySelector(".orderbook-heading");
    if (!heading) return;
    const labels = heading.querySelectorAll("span");
    if (labels.length >= 3) {
      labels[0].textContent = `Price (${quote})`;
      labels[1].textContent = `Amount (${base})`;
      labels[2].textContent = `Total (${quote})`;
    }
  }

  const orderBookGrid = $("orderBookGrid");
  if (orderBookGrid && "MutationObserver" in window) {
    const orderBookObserver = new MutationObserver(syncOrderBookLabels);
    orderBookObserver.observe(orderBookGrid, { childList: true, subtree: true });
    syncOrderBookLabels();
  }

  syncPair();
  setSide("buy");
  if ($("tradePercentOutput")) {
    $("tradePercentOutput").value = "0%";
    $("tradePercentOutput").textContent = "0%";
  }
  const initialEngine = tradeMode === "futures" ? window.BLOXIO_FUTURES : window.BLOXIO_SPOT;
  const initialExecutionReady = typeof initialEngine?.submitOrder === "function";
  if (actionButton) actionButton.disabled = !initialExecutionReady;
  if ($("actionSellBtn")) $("actionSellBtn").disabled = !initialExecutionReady;
  const initialPrice = marketPrice();
  if (initialPrice && $("tradeMarkPrice")) {
    $("tradeMarkPrice").textContent = initialPrice.toLocaleString(undefined, { maximumFractionDigits: 8 });
  }
})();