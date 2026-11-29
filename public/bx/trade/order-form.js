/* =========================================================
   BLOXIO TRADE ORDER FORM — MODULAR
   public/bx/trade/order-form.js

   Scope:
   - Owns the order-allocation percentage control UI.
   - Publishes percentage changes for a balance-aware controller.
   - Does not submit orders, validate balances, or duplicate MARKET
     order execution / total-calculation handlers.

   Expected markup:
   #bxTradePercent, #bxTradeAvailable, #orderAmount, #marketStatus
========================================================= */

"use strict";

(() => {
  if (window.__BLOXIO_ORDER_FORM_V1__) return;
  window.__BLOXIO_ORDER_FORM_V1__ = true;

  const $ = (id) => document.getElementById(id);
  const clampPercent = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.min(100, Math.max(0, number));
  };

  function setStatus(message) {
    const status = $("marketStatus");
    if (status) status.textContent = message;
  }

  function initOrderAllocation() {
    const slider = $("bxTradePercent");
    if (!slider || slider.dataset.orderFormBound === "1") return;

    slider.dataset.orderFormBound = "1";
    slider.min = "0";
    slider.max = "100";

    const publish = (rawValue) => {
      const percent = clampPercent(rawValue);
      slider.value = String(percent);
      slider.dataset.percent = String(percent);
      slider.setAttribute("aria-valuemin", "0");
      slider.setAttribute("aria-valuemax", "100");
      slider.setAttribute("aria-valuenow", String(percent));
      slider.setAttribute("aria-valuetext", `${percent}% of available balance`);

      const available = $("bxTradeAvailable");
      if (available) available.dataset.percent = String(percent);

      const detail = Object.freeze({ percent });
      document.dispatchEvent(new CustomEvent("bloxio:trade-percent", { detail }));
      return percent;
    };

    slider.addEventListener("input", () => publish(slider.value));
    slider.addEventListener("change", () => publish(slider.value));
    publish(slider.value || 0);
  }

  function init() {
    if (!document.body?.matches('[data-page="trade"], [data-page="market"]')) return;
    initOrderAllocation();
  }

  window.BLOXIO_ORDER_FORM = Object.freeze({
    init,
    setPercent: (value) => {
      const slider = $("bxTradePercent");
      if (!slider) return false;
      slider.value = String(clampPercent(value));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
