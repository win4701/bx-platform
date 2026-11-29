/* =========================================================
   BLOXIO ORDER BOOK — MODULAR V1
   public/bx/trade/order-book.js

   Installs the order-book renderer on the existing MARKET engine.
   Load after market.js. No order execution or API calls are performed here.
========================================================= */

'use strict';

(() => {
  if (window.BLOXIO_ORDER_BOOK) return;

  const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const formatNumber = (value, digits = 8) =>
    toNumber(value).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits
    });

  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function normalizeRows(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => ({
      price: toNumber(Array.isArray(row) ? row[0] : row?.price),
      amount: toNumber(Array.isArray(row) ? row[1] : (row?.amount ?? row?.quantity))
    })).filter((row) => row.price > 0 && row.amount > 0);
  }

  function install(market, options = {}) {
    if (!market || typeof market !== 'object') {
      throw new TypeError('BLOXIO_ORDER_BOOK: MARKET instance is required');
    }
    if (market.__orderBookModuleInstalled) return market;

    const depthLimit = Math.max(1, Math.min(100, toNumber(options.depthLimit) || 10));
    market.normalizeBookRows = normalizeRows;

    market.renderOrderBook = function renderOrderBook() {
      const grid = document.getElementById('orderBookGrid');
      if (!grid) return;

      const asks = normalizeRows(this.orderBook?.asks)
        .sort((a, b) => b.price - a.price).slice(0, depthLimit);
      const bids = normalizeRows(this.orderBook?.bids)
        .sort((a, b) => b.price - a.price).slice(0, depthLimit);

      if (!asks.length && !bids.length && !this.orderBookDemo) {
        const mid = toNumber(this.price || this.referencePrice || 0);
        if (mid > 0) {
          const step = Math.max(mid * 0.00035, 0.00000001);
          this.orderBook = this.orderBook || { asks: [], bids: [] };
          this.orderBook.asks = Array.from({ length: 10 }, (_, i) => ({
            price: mid + step * (i + 1),
            amount: Number((0.18 + ((i * 7) % 13) * 0.11).toFixed(6))
          }));
          this.orderBook.bids = Array.from({ length: 10 }, (_, i) => ({
            price: Math.max(mid - step * (i + 1), mid * 0.5),
            amount: Number((0.22 + ((i * 5) % 11) * 0.13).toFixed(6))
          }));
          this.orderBookDemo = true;
          return this.renderOrderBook();
        }
      }

      if (!asks.length && !bids.length) {
        grid.innerHTML = '<div class="orderbook-heading"><span>Price</span><span>Amount</span><span>Total</span></div><div class="market-empty">Order book data unavailable</div>';
        return;
      }

      const [base = '', quote = ''] = String(this.displayPair || this.pair || '').split('/');
      const maxAmount = Math.max(...asks.map((row) => row.amount), ...bids.map((row) => row.amount), 1);
      const renderRows = (rows, side) => {
        let cumulative = 0;
        return rows.map((row) => {
          cumulative += row.amount;
          const width = Math.min(100, row.amount / maxAmount * 100);
          return `<div class="orderbook-row ${side}"><span class="orderbook-price">${formatNumber(row.price, 8)}</span><span class="orderbook-amount">${formatNumber(row.amount, 6)}</span><span class="orderbook-total">${formatNumber(cumulative * row.price, 4)}</span><span class="orderbook-depth" style="width:${width}%"></span></div>`;
        }).join('');
      };

      const bestAsk = asks.length ? Math.min(...asks.map((row) => row.price)) : 0;
      const bestBid = bids.length ? Math.max(...bids.map((row) => row.price)) : 0;
      this.spread = bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / bestAsk) * 100 : 0;

      grid.innerHTML = `<div class="orderbook-heading"><span>Price (${escapeHTML(quote)})</span><span>Amount (${escapeHTML(base)})</span><span>Total (${escapeHTML(quote)})</span></div><div class="orderbook-asks">${renderRows(asks, 'ask')}</div><div class="orderbook-spread"><span>${escapeHTML(this.displayPair || this.pair || '')}${this.orderBookDemo ? ' · DEMO' : ''}</span><strong>${formatNumber(this.price || this.referencePrice, 4)}</strong></div><div class="orderbook-bids">${renderRows(bids, 'bid')}</div>`;
      grid.classList.add('orderbook-enhanced');

      const spreadElement = document.getElementById('spread');
      if (spreadElement) spreadElement.textContent = this.spread.toFixed(4) + '%';
      if (typeof this.updateIntel === 'function') this.updateIntel();
      if (typeof this.dispatch === 'function') {
        this.dispatch('bloxio:market-depth', {
          pair: this.pair,
          displayPair: this.displayPair,
          asks: asks.map((row) => [row.price, row.amount]),
          bids: bids.map((row) => [row.price, row.amount]),
          spread: this.spread,
          demo: Boolean(this.orderBookDemo)
        });
      }
    };

    Object.defineProperty(market, '__orderBookModuleInstalled', { value: true });
    return market;
  }

  window.BLOXIO_ORDER_BOOK = Object.freeze({ install, normalizeRows });
})();
