/*
 * BLOXIO Market UI layer.
 * Deliberately does NOT replace window.MARKET or own API/order execution.
 * It reads the existing pair registry and hands pair selection to the V10 engine.
 */
(function (root) {
  "use strict";
  if (root.BLOXIOTrade && root.BLOXIOTrade.initialized) return;

  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const BX = root.BLOXIOTrade = root.BLOXIOTrade || {};
  const filters = root.BLOXIOTradeFilters;
  const catalogue = () => root.BLOXIOTradeMarketData || [];

  function currentPair() {
    return BX.normalizePair(root.MARKET?.pair || root.MARKET?.displayPair || "BX_USDT");
  }
  function tickerFor(pair) {
    return root.MARKET?.pairTickerCache?.[pair] || {};
  }
  function priceText(value) { return BX.formatPrice(value, 8); }
  function safeIcon(pair) {
    return BX.escapeHTML(pair.icon || `/assets/images/coins/${String(pair.base).toLowerCase()}.png`);
  }
  function renderRows() {
    const tbody = $("[data-bx-market-rows]");
    if (!tbody) return;
    const rows = filters.apply(catalogue());
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="bx-empty">No markets match your filters.</td></tr>';
      return;
    }
    const selected = currentPair();
    tbody.innerHTML = rows.map(function (pair) {
      const key = BX.normalizePair(pair.id);
      const ticker = tickerFor(key);
      const price = Number(ticker.price);
      const change = Number(ticker.change);
      const hasChange = Number.isFinite(change);
      const isUp = hasChange && change >= 0;
      const favorite = root.BLOXIOTradeWatchlist.has(pair.id);
      return `<tr data-bx-pair="${BX.escapeHTML(key)}" class="${selected === key ? "is-active" : ""}" tabindex="0" aria-selected="${selected === key}">
        <td><div class="bx-market-asset">
          <button class="bx-market-star" type="button" data-bx-favorite="${BX.escapeHTML(pair.id)}" aria-label="Toggle ${BX.escapeHTML(pair.base)} favorite" aria-pressed="${favorite}">${favorite ? "★" : "☆"}</button>
          <span class="bx-token-icon"><img src="${safeIcon(pair)}" alt="" loading="lazy" onerror="this.hidden=true;this.parentElement.textContent='${BX.escapeHTML(pair.base.slice(0,3))}'"></span>
          <span class="bx-market-coin-name"><strong>${BX.escapeHTML(pair.base)}/${BX.escapeHTML(pair.quote)}</strong><small>${BX.escapeHTML(pair.name)}</small></span>
        </div></td>
        <td class="bx-market-price">${priceText(price)}</td>
        <td>${hasChange ? `<span class="bx-change ${isUp ? "is-up" : "is-down"}">${isUp ? "+" : ""}${change.toFixed(2)}%</span>` : '<span class="bx-market-volume">—</span>'}</td>
        <td class="bx-market-volume">${ticker.volume ? BX.escapeHTML(ticker.volume) : "—"}</td>
      </tr>`;
    }).join("");
  }

  function selectPair(key) {
    const normalized = BX.normalizePair(key);
    const pair = catalogue().find(item => BX.normalizePair(item.id) === normalized);
    if (!pair) return;
    try {
      if (root.MARKET && typeof root.MARKET.connectPair === "function") {
        root.MARKET.connectPair(normalized);
      } else {
        BX.emit("bloxio:market-pair-changed", {
          pair: normalized,
          displayPair: BX.displayPair(normalized),
          base: pair.base,
          quote: pair.quote,
          source: "market-ui"
        });
      }
      try { root.localStorage.setItem("bloxio:selectedMarketPair", BX.displayPair(normalized)); } catch (_) {}
    } catch (error) {
      console.error("[BLOXIO MARKET UI] Pair selection failed", error);
      setStatus("Unable to select this market pair.", "error");
    }
    renderRows();
  }

  function setStatus(message, kind) {
    const node = $("[data-bx-market-status]");
    if (!node) return;
    node.textContent = message || "";
    node.dataset.kind = kind || "info";
  }

  function bind() {
    const search = $("[data-bx-market-search]");
    root.BLOXIOTradeSearch?.bind(search, value => { filters.setQuery(value); renderRows(); });

    $$("[data-bx-market-category]").forEach(button => {
      if (button.dataset.bxBound === "1") return;
      button.dataset.bxBound = "1";
      button.addEventListener("click", function () {
        filters.setCategory(button.dataset.bxMarketCategory);
        $$("[data-bx-market-category]").forEach(tab => tab.setAttribute("aria-selected", String(tab === button)));
        renderRows();
      });
    });

    const quote = $("[data-bx-market-quote]");
    quote?.addEventListener("change", () => { filters.setQuote(quote.value); renderRows(); });

    const favorites = $("[data-bx-favorites-only]");
    favorites?.addEventListener("click", () => {
      const active = favorites.getAttribute("aria-pressed") !== "true";
      filters.setFavoritesOnly(active);
      favorites.setAttribute("aria-pressed", String(active));
      favorites.textContent = active ? "★ Favorites only" : "☆ Favorites only";
      renderRows();
    });

    const tbody = $("[data-bx-market-rows]");
    tbody?.addEventListener("click", event => {
      const favorite = event.target.closest("[data-bx-favorite]");
      if (favorite) {
        event.stopPropagation();
        root.BLOXIOTradeWatchlist.toggle(favorite.dataset.bxFavorite);
        renderRows();
        return;
      }
      const row = event.target.closest("[data-bx-pair]");
      if (row) selectPair(row.dataset.bxPair);
    });
    tbody?.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-bx-pair]")) {
        event.preventDefault();
        selectPair(event.target.dataset.bxPair);
      }
    });

    document.addEventListener("bloxio:market-pair-changed", renderRows);
    document.addEventListener("bloxio:market-price", event => {
      const detail = event.detail || {};
      const pairKey = BX.normalizePair(detail.pair || "");
      if (!pairKey) return;
      const row = tbody?.querySelector(`[data-bx-pair="${CSS.escape(pairKey)}"]`);
      if (row) {
        const price = row.querySelector(".bx-market-price");
        if (price) price.textContent = priceText(detail.price);
      }
    });
    document.addEventListener("bloxio:market-ticker", renderRows);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) renderRows(); });
  }

  BX.refresh = renderRows;
  BX.selectPair = selectPair;
  BX.initialized = true;
  function init() {
    if (!$("[data-bx-market-rows]")) return;
    bind();
    renderRows();
    setStatus("Market catalogue ready. Live values appear when the platform feed is connected.", "info");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();
})(window);
