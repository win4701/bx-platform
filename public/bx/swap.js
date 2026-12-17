/* ==========================================================================
   BLOXIO SWAP ENGINE — FULL ACTIVATED V8 (Balance + Execution + Fallback)
   File: public/bx/swap.js
   Registry: public/bx/data/coins.js
========================================================================== */

import { SWAP_COINS } from "./data/coins.js";

(() => {
  "use strict";

  /* ========================================================================
     01. INITIALIZATION
  ======================================================================== */

  const root = document.getElementById("bloxioSwap");

  if (!root || root.dataset.initialized === "true") {
    return;
  }

  root.dataset.initialized = "true";

  const byId = (id) => document.getElementById(id);

  const CONFIG = Object.freeze({
    pricesUrl: "/api/market/prices",
    refreshInterval: 15000,
    requestTimeout: 8000,
    feeRate: 0.003,
    slippageRate: 0.005,
    maxAmount: Number.MAX_SAFE_INTEGER,
    defaultFrom: "BX",
    defaultTo: "XBC"
  });

  const FALLBACK_PRICES = Object.freeze({
    BX: 45,
    XBC: 12,
    EUBX: 1,
    STR: 0.25,
    BNB: 620,
    SOL: 180,
    USDT: 1,
    USDC: 1,
    ETC: 35,
    LTC: 85,
    XRP: 0.65,
    DOGE: 0.18,
    TON: 7
  });

  const TOTAL_ADJUSTMENT = 1 - (1 - CONFIG.feeRate) * (1 - CONFIG.slippageRate);

  /* ========================================================================
     02. USER INTERFACE ELEMENTS
  ======================================================================== */

  const ui = {
    amount: byId("bxsSwapAmount"),
    receive: byId("bxsSwapReceive"),
    fromBalance: byId("bxsFromBalance"),
    toBalance: byId("bxsToBalance"),
    fromUsd: byId("bxsFromUsd"),
    toUsd: byId("bxsToUsd"),
    rate: byId("bxsSwapRate"),
    deduction: byId("bxsSwapDeduction"),
    message: byId("bxsSwapMessage"),
    execute: byId("bxsSwapExecute"),
    reverse: byId("bxsSwapReverse")
  };

  const sides = {
    from: {
      trigger: byId("bxsFromTrigger"),
      menu: byId("bxsFromMenu"),
      search: byId("bxsFromSearch"),
      options: byId("bxsFromOptions"),
      icon: byId("bxsFromIcon"),
      symbol: byId("bxsFromSymbol"),
      name: byId("bxsFromName")
    },
    to: {
      trigger: byId("bxsToTrigger"),
      menu: byId("bxsToMenu"),
      search: byId("bxsToSearch"),
      options: byId("bxsToOptions"),
      icon: byId("bxsToIcon"),
      symbol: byId("bxsToSymbol"),
      name: byId("bxsToName")
    }
  };

  /* ========================================================================
     03. REQUIRED ELEMENT VALIDATION
  ======================================================================== */

  const criticalElements = [
    ui.amount,
    ui.receive,
    ui.message,
    ui.execute,
    ui.reverse,
    ...Object.values(sides).flatMap((side) => [
      side.trigger,
      side.menu,
      side.search,
      side.options,
      side.icon,
      side.symbol
    ])
  ];

  const missingCritical = criticalElements.filter((el) => !el);

  if (missingCritical.length) {
    console.error(
      "[Bloxio Swap] Missing critical HTML elements. Swap cannot initialize.",
      missingCritical
    );
    root.dataset.initialized = "false";
    return;
  }

  /* ========================================================================
     04. COIN REGISTRY
  ======================================================================== */

  const coins = (Array.isArray(SWAP_COINS) ? SWAP_COINS : [])
    .filter(
      (asset) =>
        asset &&
        asset.swap !== false &&
        typeof asset.symbol === "string" &&
        typeof asset.name === "string" &&
        typeof asset.icon === "string"
    )
    .map((asset) => {
      const symbol = asset.symbol.trim().toUpperCase();
      const rawPrice = asset.priceInUSDT ?? asset.price ?? FALLBACK_PRICES[symbol];
      const price = Number(rawPrice);
      return {
        symbol,
        name: asset.name.trim(),
        icon: asset.icon,
        category: asset.category || "other",
        priceInUSDT: Number.isFinite(price) && price > 0 ? price : null
      };
    })
    .filter((asset) => asset.symbol && asset.name && asset.icon);

  const coinMap = new Map(coins.map((asset) => [asset.symbol, asset]));

  /* ========================================================================
     05. APPLICATION STATE
  ======================================================================== */

  const state = {
    from: coinMap.has(CONFIG.defaultFrom) ? CONFIG.defaultFrom : coins[0]?.symbol || "",
    to: coinMap.has(CONFIG.defaultTo) ? CONFIG.defaultTo : coins[1]?.symbol || "",
    prices: {},
    quote: null,
    loadingPrices: false,
    executing: false,
    priceError: false,
    lastPriceUpdate: 0,
    refreshTimer: null,
    requestController: null,
    openPicker: null,
    history: []
  };

  /* ========================================================================
     06. UTILITIES & WALLET BRIDGE
  ======================================================================== */

  const toNumber = (value) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value.replace(/,/g, ""));
      return Number.isFinite(parsed) ? parsed : NaN;
    }
    return NaN;
  };

  const formatNumber = (value, digits = 6) => {
    const number = toNumber(value);
    if (!Number.isFinite(number)) return "—";
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: 2
    }).format(number);
  };

  const formatUSD = (value) => {
    const number = toNumber(value);
    if (!Number.isFinite(number)) return "—";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2
    }).format(number);
  };

  const getCoin = (symbol) => {
    return coinMap.get(String(symbol || "").trim().toUpperCase()) || null;
  };

  const getAssetIcon = (asset) => {
    if (!asset) return "";
    try {
      const registry = window.BLOXIO_ICONS;
      const resolved = registry?.token?.(asset.symbol, { extension: "png" });
      return typeof resolved === "string" && resolved.trim() ? resolved : asset.icon;
    } catch (_) {
      return asset.icon;
    }
  };

  const setMessage = (message, type = "info") => {
    if (!ui.message) return;
    ui.message.textContent = message;
    ui.message.dataset.state = type;
  };

  const setText = (element, value) => {
    if (element) element.textContent = String(value);
  };

  const getPrice = (symbol) => {
    const key = String(symbol || "").toUpperCase();
    const marketPrice = toNumber(state.prices[key]);
    if (Number.isFinite(marketPrice) && marketPrice > 0) return marketPrice;

    const asset = getCoin(key);
    if (asset && Number.isFinite(asset.priceInUSDT) && asset.priceInUSDT > 0) {
      return asset.priceInUSDT;
    }

    const fallback = toNumber(FALLBACK_PRICES[key]);
    return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
  };

  function getBalance(symbol) {
    const key = String(symbol || "").toUpperCase();
    if (!key) return 0;

    if (window.BX_BALANCE && typeof window.BX_BALANCE.get === "function") {
      const val = toNumber(window.BX_BALANCE.get(key));
      if (Number.isFinite(val)) return Math.max(0, val);
    }

    const wallet = window.WALLET || window.BX_STATE?.wallet || null;
    if (wallet) {
      if (typeof wallet.getBalance === "function") {
        const val = toNumber(wallet.getBalance(key));
        if (Number.isFinite(val)) return Math.max(0, val);
      }
      if (wallet.balances && typeof wallet.balances[key] !== "undefined") {
        return Math.max(0, toNumber(wallet.balances[key]) || 0);
      }
      if (typeof wallet[key] !== "undefined") {
        return Math.max(0, toNumber(wallet[key]) || 0);
      }
    }

    return 0;
  }

  function deductBalance(symbol, amount) {
    const key = String(symbol || "").toUpperCase();
    const qty = Number(amount || 0);
    if (!key || qty <= 0) return false;

    const current = getBalance(key);
    if (current < qty) return false;

    if (window.BX_BALANCE && typeof window.BX_BALANCE.sub === "function") {
      window.BX_BALANCE.sub(key, qty);
      return true;
    }

    const wallet = window.WALLET || window.BX_STATE?.wallet || null;
    if (wallet) {
      if (typeof wallet.debit === "function") {
        wallet.debit(key, qty);
      } else if (typeof wallet.subBalance === "function") {
        wallet.subBalance(key, qty);
      } else if (wallet.balances && typeof wallet.balances[key] === "number") {
        wallet.balances[key] = Math.max(0, wallet.balances[key] - qty);
      } else if (typeof wallet[key] === "number") {
        wallet[key] = Math.max(0, wallet[key] - qty);
      }
      if (typeof wallet.render === "function") wallet.render();
      return true;
    }

    return false;
  }

  function creditBalance(symbol, amount) {
    const key = String(symbol || "").toUpperCase();
    const qty = Number(amount || 0);
    if (!key || qty <= 0) return false;

    if (window.BX_BALANCE && typeof window.BX_BALANCE.add === "function") {
      window.BX_BALANCE.add(key, qty);
      return true;
    }

    const wallet = window.WALLET || window.BX_STATE?.wallet || null;
    if (wallet) {
      if (typeof wallet.credit === "function") {
        wallet.credit(key, qty);
      } else if (typeof wallet.addBalance === "function") {
        wallet.addBalance(key, qty);
      } else if (wallet.balances && typeof wallet.balances[key] === "number") {
        wallet.balances[key] += qty;
      } else if (typeof wallet[key] === "number") {
        wallet[key] += qty;
      } else {
        wallet[key] = (Number(wallet[key]) || 0) + qty;
      }
      if (typeof wallet.render === "function") wallet.render();
      return true;
    }

    return false;
  }

  /* ========================================================================
     07. BUTTON & BALANCE DISPLAY
  ======================================================================== */

  function renderBalances() {
    const fromBal = getBalance(state.from);
    const toBal = getBalance(state.to);
    setText(ui.fromBalance, `${formatNumber(fromBal, 4)} ${state.from}`);
    setText(ui.toBalance, `${formatNumber(toBal, 4)} ${state.to}`);
  }

  function updateExecuteButton(valid = false) {
    const enabled = valid === true && !state.executing;
    ui.execute.disabled = !enabled;
    ui.execute.classList.toggle("is-ready", enabled);
    ui.execute.setAttribute("aria-disabled", String(!enabled));
    ui.execute.setAttribute("aria-busy", String(state.executing));
    ui.execute.textContent = state.executing ? "PROCESSING..." : "CONFIRM SWAP";
  }

  /* ========================================================================
     08. SELECTED ASSET RENDERING
  ======================================================================== */

  function renderSelected(which) {
    const asset = getCoin(state[which]);
    if (!asset) return;
    const side = sides[which];

    side.icon.src = getAssetIcon(asset);
    side.icon.alt = asset.symbol;
    side.icon.style.visibility = "visible";
    side.icon.onerror = () => {
      side.icon.style.visibility = "hidden";
    };
    side.icon.onload = () => {
      side.icon.style.visibility = "visible";
    };

    side.symbol.textContent = asset.symbol;
    if (side.name) side.name.textContent = asset.name;

    side.trigger.setAttribute("aria-label", `Select ${which} asset. Current asset: ${asset.symbol}`);
  }

  /* ========================================================================
     09. ASSET PICKER
  ======================================================================== */

  function closeMenus() {
    Object.values(sides).forEach((side) => {
      side.menu.hidden = true;
      side.trigger.setAttribute("aria-expanded", "false");
    });
    state.openPicker = null;
  }

  function renderOptions(which, query = "") {
    const side = sides[which];
    if (!side) return;

    const search = query.trim().toLowerCase();
    const found = coins.filter(
      (asset) =>
        asset.symbol.toLowerCase().includes(search) || asset.name.toLowerCase().includes(search)
    );

    side.options.replaceChildren();

    if (!found.length) {
      const empty = document.createElement("div");
      empty.className = "bxs-swap-empty";
      empty.textContent = "No matching assets.";
      side.options.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();

    found.forEach((asset) => {
      const selected = state[which] === asset.symbol;
      const opposite = which === "from" ? "to" : "from";
      const conflict = state[opposite] === asset.symbol;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "bxs-swap-option";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(selected));
      button.disabled = conflict && !selected;

      const image = document.createElement("img");
      image.src = getAssetIcon(asset);
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.onerror = () => {
        image.style.visibility = "hidden";
      };

      const copy = document.createElement("span");
      const symbol = document.createElement("strong");
      symbol.textContent = asset.symbol;
      const name = document.createElement("small");
      name.textContent = asset.name;
      copy.append(symbol, name);
      button.append(image, copy);

      button.addEventListener("click", () => {
        if (button.disabled) return;
        state[which] = asset.symbol;
        closeMenus();
        renderAll();
        updateQuote();
      });

      fragment.append(button);
    });

    side.options.append(fragment);
  }

  function openMenu(which) {
    closeMenus();
    const side = sides[which];
    if (!side) return;

    side.menu.hidden = false;
    side.trigger.setAttribute("aria-expanded", "true");
    state.openPicker = which;
    side.search.value = "";
    renderOptions(which);
    side.search.focus();
  }

  /* ========================================================================
     10. MARKET PRICE API
  ======================================================================== */

  function normalizePriceData(data) {
    const source = data?.prices ?? data?.data?.prices ?? data?.data ?? data;
    const result = {};

    if (Array.isArray(source)) {
      source.forEach((item) => {
        if (!item || !item.symbol) return;
        const price = toNumber(item.usd ?? item.price ?? item.last ?? item.close);
        if (price > 0) result[String(item.symbol).toUpperCase()] = price;
      });
      return result;
    }

    if (source && typeof source === "object") {
      Object.entries(source).forEach(([key, value]) => {
        const price = toNumber(
          typeof value === "object" && value !== null
            ? value.usd ?? value.price ?? value.last ?? value.close
            : value
        );
        if (price > 0) result[key.toUpperCase()] = price;
      });
    }

    return result;
  }

  async function refreshPrices() {
    if (state.loadingPrices) return false;
    state.loadingPrices = true;

    if (state.requestController) state.requestController.abort();
    const controller = new AbortController();
    state.requestController = controller;

    const timeout = setTimeout(() => controller.abort(), CONFIG.requestTimeout);

    try {
      const response = await fetch(CONFIG.pricesUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal
      });

      if (!response.ok) throw new Error(`Market API error: ${response.status}`);

      const data = await response.json();
      const prices = normalizePriceData(data);

      if (!Object.keys(prices).length) throw new Error("No valid market prices returned.");

      state.prices = { ...state.prices, ...prices };
      state.lastPriceUpdate = Date.now();
      state.priceError = false;

      if (state.openPicker) renderOptions(state.openPicker);
      updateQuote();
      return true;
    } catch (_) {
      state.priceError = true;
      updateQuote();
      return false;
    } finally {
      clearTimeout(timeout);
      state.loadingPrices = false;
      state.requestController = null;
    }
  }

  /* ========================================================================
     11. QUOTE CALCULATION
  ======================================================================== */

  function calculateQuote() {
    const from = getCoin(state.from);
    const to = getCoin(state.to);
    const rawAmount = ui.amount.value.trim();
    const amount = toNumber(rawAmount);

    if (!from || !to) return { error: "Choose both assets." };
    if (from.symbol === to.symbol) return { error: "Choose two different assets." };
    if (rawAmount === "" || !Number.isFinite(amount) || amount <= 0 || amount > CONFIG.maxAmount) {
      return { error: "Enter a valid amount greater than zero." };
    }

    const fromPrice = getPrice(from.symbol);
    const toPrice = getPrice(to.symbol);

    if (fromPrice <= 0 || toPrice <= 0) {
      return { error: "Unable to resolve asset price right now." };
    }

    const fromValue = amount * fromPrice;
    const grossReceive = fromValue / toPrice;
    const feeAmount = grossReceive * CONFIG.feeRate;
    const afterFee = grossReceive - feeAmount;
    const slippageAmount = afterFee * CONFIG.slippageRate;
    const netReceive = afterFee - slippageAmount;
    const exchangeRate = fromPrice / toPrice;

    if (!Number.isFinite(netReceive) || netReceive <= 0) {
      return { error: "Unable to calculate a valid quote." };
    }

    const availableBalance = getBalance(from.symbol);
    if (amount > availableBalance) {
      return {
        error: `Insufficient ${from.symbol} balance (${formatNumber(availableBalance, 4)} available).`
      };
    }

    return {
      valid: true,
      from,
      to,
      amount,
      fromPrice,
      toPrice,
      fromValue,
      grossReceive,
      feeAmount,
      slippageAmount,
      netReceive,
      exchangeRate,
      feeRate: CONFIG.feeRate,
      slippageRate: CONFIG.slippageRate,
      totalAdjustment: TOTAL_ADJUSTMENT,
      timestamp: Date.now()
    };
  }

  /* ========================================================================
     12. UPDATE QUOTE DISPLAY
  ======================================================================== */

  function updateQuote() {
    renderBalances();
    const quote = calculateQuote();
    state.quote = null;

    setText(ui.deduction, `${(TOTAL_ADJUSTMENT * 100).toFixed(2)}%`);

    if (!quote.valid) {
      ui.receive.value = "—";
      setText(ui.fromUsd, "—");
      setText(ui.toUsd, "—");
      setText(ui.rate, "—");
      updateExecuteButton(false);
      setMessage(quote.error, "warning");
      return null;
    }

    state.quote = quote;
    ui.receive.value = formatNumber(quote.netReceive, 6);
    setText(ui.fromUsd, formatUSD(quote.fromValue));
    setText(ui.toUsd, formatUSD(quote.netReceive * quote.toPrice));
    setText(ui.rate, `1 ${quote.from.symbol} = ${formatNumber(quote.exchangeRate, 6)} ${quote.to.symbol}`);

    updateExecuteButton(true);
    setMessage(
      `Ready to swap ${formatNumber(quote.amount, 4)} ${quote.from.symbol} → ${formatNumber(quote.netReceive, 6)} ${quote.to.symbol}.`,
      "success"
    );

    return quote;
  }

  /* ========================================================================
     13. REVERSE SWAP
  ======================================================================== */

  function reversePair() {
    const previousFrom = state.from;
    state.from = state.to;
    state.to = previousFrom;
    renderAll();
    updateQuote();
  }

  /* ========================================================================
     14. RENDER ALL
  ======================================================================== */

  function renderAll() {
    renderSelected("from");
    renderSelected("to");
    renderBalances();
    if (state.openPicker) {
      renderOptions(state.openPicker);
    }
  }

  /* ========================================================================
     15. EXECUTE SWAP
  ======================================================================== */

  function handleExecute() {
    if (state.executing) return;

    const quote = calculateQuote();
    if (!quote || !quote.valid) {
      updateQuote();
      return;
    }

    state.executing = true;
    updateExecuteButton(false);

    try {
      const debited = deductBalance(quote.from.symbol, quote.amount);
      if (!debited) {
        setMessage(`Insufficient ${quote.from.symbol} balance to complete swap.`, "error");
        return;
      }

      const credited = creditBalance(quote.to.symbol, quote.netReceive);
      if (!credited) {
        creditBalance(quote.from.symbol, quote.amount);
        setMessage("Unable to credit destination asset. Swap reverted.", "error");
        return;
      }

      const record = {
        id: "swap-" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36),
        from: quote.from.symbol,
        to: quote.to.symbol,
        amount: quote.amount,
        received: quote.netReceive,
        rate: quote.exchangeRate,
        time: Date.now()
      };

      state.history.unshift(record);
      if (state.history.length > 50) state.history.length = 50;

      ui.amount.value = "";
      state.quote = null;

      window.dispatchEvent(new CustomEvent("bx:swap-complete", { detail: record }));
      window.dispatchEvent(new CustomEvent("bx:balances:updated"));

      renderBalances();
      updateQuote();
      setMessage(
        `Swapped ${formatNumber(quote.amount, 4)} ${quote.from.symbol} for ${formatNumber(quote.netReceive, 6)} ${quote.to.symbol}.`,
        "success"
      );
    } finally {
      state.executing = false;
      updateExecuteButton(false);
    }
  }

  /* ========================================================================
     16. EVENT LISTENERS
  ======================================================================== */

  Object.entries(sides).forEach(([which, side]) => {
    side.trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      if (side.menu.hidden) {
        openMenu(which);
      } else {
        closeMenus();
      }
    });

    side.search.addEventListener("input", () => {
      renderOptions(which, side.search.value);
    });
  });

  $$("[data-swap-quick]", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const pct = toNumber(btn.dataset.swapQuick);
      if (!Number.isFinite(pct) || pct <= 0) return;
      const available = getBalance(state.from);
      const nextAmount = pct >= 100 ? available : (available * pct) / 100;
      ui.amount.value = nextAmount > 0 ? Number(nextAmount.toFixed(6)) : "";
      updateQuote();
    });
  });

  ui.amount.addEventListener("input", () => updateQuote());
  ui.amount.addEventListener("change", () => updateQuote());
  ui.reverse.addEventListener("click", () => reversePair());
  ui.execute.addEventListener("click", () => handleExecute());

  window.addEventListener("bx:balances:updated", () => {
    renderBalances();
    updateQuote();
  });

  document.addEventListener("click", (event) => {
    if (!root.contains(event.target)) closeMenus();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenus();
  });

  /* ========================================================================
     17. PRICE REFRESH TIMER
  ======================================================================== */

  function startPriceRefresh() {
    if (state.refreshTimer) clearInterval(state.refreshTimer);
    state.refreshTimer = setInterval(() => {
      if (document.visibilityState === "visible") refreshPrices();
    }, CONFIG.refreshInterval);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshPrices();
  });

  /* ========================================================================
     18. PUBLIC API
  ======================================================================== */

  window.BloxioSwap = Object.freeze({
    getState() {
      return {
        from: state.from,
        to: state.to,
        quote: state.quote ? { ...state.quote } : null,
        prices: { ...state.prices },
        loadingPrices: state.loadingPrices,
        priceError: state.priceError,
        lastPriceUpdate: state.lastPriceUpdate,
        history: [...state.history]
      };
    },

    setPair(from, to) {
      const source = String(from).toUpperCase();
      const destination = String(to).toUpperCase();
      if (!coinMap.has(source) || !coinMap.has(destination) || source === destination) {
        return false;
      }
      state.from = source;
      state.to = destination;
      renderAll();
      updateQuote();
      return true;
    },

    reverse() {
      reversePair();
      return this.getState();
    },

    execute() {
      return handleExecute();
    },

    refreshPrices() {
      return refreshPrices();
    },

    updateQuote() {
      return updateQuote();
    },

    getAssets() {
      return coins.map((asset) => ({ ...asset }));
    }
  });

  /* ========================================================================
     19. INITIALIZATION
  ======================================================================== */

  renderAll();
  setText(ui.deduction, `${(TOTAL_ADJUSTMENT * 100).toFixed(2)}%`);
  updateExecuteButton(false);
  updateQuote();
  startPriceRefresh();
  refreshPrices();

  root.dataset.assetCount = String(coins.length);
  root.dataset.swapVersion = "8.0";

  console.info(`[Bloxio Swap V8] Active and ready. ${coins.length} assets loaded.`);
})();
