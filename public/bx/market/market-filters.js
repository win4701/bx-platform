/* =========================================================
   BLOXIO MARKET FILTERS
   public/bx/market/market-filters.js

   Loaded before market.js. Owns category and spot/futures tabs;
   quote selection remains managed by the market engine.
========================================================= */
(function (root, doc) {
  "use strict";

  const VALID_CATEGORIES = new Set([
    "crypto",
    "fan-tokens",
    "companies",
    "commodities"
  ]);
  const VALID_MODES = new Set(["spot", "futures"]);

  const all = selector => Array.from(doc.querySelectorAll(selector));

  function setPressedState(selector, activeButton, attribute) {
    all(selector).forEach(button => {
      const active = button === activeButton;
      button.classList.toggle("active", active);
      button.setAttribute(attribute, String(active));
    });
  }

  function render(market) {
    if (typeof market.renderBloxioPairs === "function") {
      market.renderBloxioPairs();
    }
  }

  function bind(market) {
    if (!market || typeof market !== "object") return false;

    all("[data-market-category]").forEach(button => {
      if (button.dataset.bloxioFilterBound === "1") return;
      button.dataset.bloxioFilterBound = "1";
      // The legacy engine uses this guard; avoid duplicate click handlers.
      button.dataset.bound = "1";

      button.addEventListener("click", () => {
        const category = button.dataset.marketCategory;
        if (!VALID_CATEGORIES.has(category)) return;
        market.marketCategory = category;
        setPressedState("[data-market-category]", button, "aria-selected");
        render(market);
      });
    });

    all("[data-bx-market-mode]").forEach(button => {
      if (button.dataset.bloxioFilterBound === "1") return;
      button.dataset.bloxioFilterBound = "1";
      // Prevent the legacy engine from registering a second listener.
      button.dataset.bound = "1";

      button.addEventListener("click", () => {
        const mode = button.dataset.bxMarketMode;
        if (!VALID_MODES.has(mode)) return;
        market.marketMode = mode;
        setPressedState("[data-bx-market-mode]", button, "aria-pressed");

        const note = doc.getElementById("bxMarketModeNote");
        if (note) {
          note.textContent = mode === "futures"
            ? "Futures markets — display preview"
            : "Spot markets";
        }

        render(market);
        root.BXChart?.resize?.();
      });
    });

    return true;
  }

  const api = Object.freeze({ bind, validCategories: Object.freeze([...VALID_CATEGORIES]) });
  root.BLOXIO_MARKET_FILTERS = api;

  function boot() {
    if (root.MARKET) bind(root.MARKET);
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(window, document);
