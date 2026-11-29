/* =========================================================
   BLOXIO TRADE FEED MODULE
   public/bx/trade/trade-feed.js

   Owns recent-trade retrieval and rendering for MARKET.
   API access, pair selection and lifecycle remain owned by MARKET.
========================================================= */
(function (root) {
  "use strict";

  if (root.BLOXIO_TRADE_FEED) return;

  const number = value => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const format = (value, digits) => number(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits
  });

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);

  const getLimit = config => Math.max(1, Math.min(500, Number(config?.historyLimit) || 50));

  function createMethods(config) {
    const historyLimit = getLimit(config);

    return {
      async refreshTrades() {
        const generation = this.generation;
        try {
          const response = await this.apiGet(config.endpoints.trades, {
            pair: this.pair,
            limit: historyLimit
          });
          if (generation !== this.generation || this.destroyed) return;
          const data = this.unwrap(response, "trades");
          if (!Array.isArray(data)) throw new Error("INVALID_TRADES_RESPONSE");
          this.trades = data;
          this.renderHistory();
        } catch (error) {
          if (generation !== this.generation || this.destroyed) return;
          console.warn("[BLOXIO TRADE FEED]", error);
          this.showEmptyHistory("Trade history unavailable");
        }
      },

      renderHistory() {
        const grid = root.document?.getElementById("tradeHistoryGrid");
        if (!grid) return;

        const trades = Array.isArray(this.trades) ? this.trades.slice(0, historyLimit) : [];
        if (!trades.length) {
          this.showEmptyHistory("No completed trades");
          return;
        }

        grid.replaceChildren();
        const fragment = root.document.createDocumentFragment();
        trades.forEach(trade => {
          const side = String(trade?.side || trade?.type || "buy").toLowerCase();
          const price = number(trade?.price);
          const amount = number(trade?.amount ?? trade?.quantity);
          const timestamp = trade?.time ?? trade?.timestamp ?? trade?.createdAt;
          const parsedTime = timestamp == null ? NaN : new Date(timestamp).getTime();
          const time = Number.isFinite(parsedTime)
            ? new Date(parsedTime).toLocaleTimeString()
            : "--";

          const row = root.document.createElement("div");
          row.className = `trade-row ${side === "sell" ? "sell" : "buy"}`;
          row.dataset.side = side === "sell" ? "sell" : "buy";

          // Keep the existing four-field market history contract.
          [time, side.toUpperCase(), format(price, 8), format(amount, 6)].forEach(value => {
            const cell = root.document.createElement("span");
            cell.textContent = value;
            row.appendChild(cell);
          });
          fragment.appendChild(row);
        });
        grid.appendChild(fragment);

        if (typeof this.dispatch === "function") {
          this.dispatch("bloxio:market-trades", {
            pair: this.pair,
            displayPair: this.displayPair,
            trades
          });
        }
      },

      showEmptyHistory(message) {
        const grid = root.document?.getElementById("tradeHistoryGrid");
        if (!grid) return;
        const empty = root.document.createElement("div");
        empty.className = "trade-empty";
        empty.textContent = String(message || "No trade history");
        grid.replaceChildren(empty);
      }
    };
  }

  root.BLOXIO_TRADE_FEED = Object.freeze({
    version: "1.0.0",
    install(market, config) {
      if (!market || typeof market !== "object") {
        throw new TypeError("BLOXIO_TRADE_FEED requires a MARKET instance");
      }
      if (!config?.endpoints?.trades) {
        throw new TypeError("BLOXIO_TRADE_FEED requires endpoints.trades");
      }
      Object.assign(market, createMethods(config));
      return market;
    }
  });
})(window);
