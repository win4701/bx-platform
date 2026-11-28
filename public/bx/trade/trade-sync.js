/*
 * Safe presentation bridge for the existing trade.js + market.js V10.
 * Does not submit orders, replace selects, or modify the API layer.
 */
(function (root) {
  "use strict";
  const $ = id => document.getElementById(id);
  const COMMODITIES = new Set(["XAU","XAG","XPT","XPD","COPPER","OIL","BRENT","NG","RHODIUM","IRIDIUM"]);
  const aliases = { XAU:"gold", XAG:"silver", XPT:"platinum", XPD:"palladium" };

  function iconPath(base) {
    const symbol = String(base || "BX").toUpperCase();
    const folder = COMMODITIES.has(symbol) ? "commodities" : "coins";
    const file = aliases[symbol] || symbol.toLowerCase();
    const fallback = `/assets/images/${folder}/${file}.png`;
    try {
      const api = root.BLOXIO_ICONS;
      const resolved = COMMODITIES.has(symbol) ? api?.commodity?.(symbol) : api?.token?.(symbol, { extension:"png" });
      return resolved || fallback;
    } catch (_) { return fallback; }
  }
  function sync(detail) {
    const market = root.MARKET;
    const pair = String(detail?.displayPair || market?.displayPair || detail?.pair || "BX/USDT").replace("_","/");
    const [base = "BX", quote = "USDT"] = pair.split("/");
    const icon = $("tradeBaseIcon");
    if (icon) { icon.src = iconPath(base); icon.alt = base; }
    if ($("bxBaseSymbol")) $("bxBaseSymbol").textContent = base;
    if ($("bxQuoteSymbol")) $("bxQuoteSymbol").textContent = quote;
    if ($("bxTotalSymbol")) $("bxTotalSymbol").textContent = quote;
    if ($("tradeTitle")) $("tradeTitle").textContent = `${base} Trading`;
    [["orderPrice",quote],["orderAmount",base],["orderTotal",quote]].forEach(([id,unit]) => {
      const input = $(id);
      if (input) input.dataset.unit = unit;
    });
  }
  document.addEventListener("bloxio:market-pair-changed", event => sync(event.detail || {}));
  document.addEventListener("DOMContentLoaded", () => sync({}), { once:true });
  root.BLOXIOTradePairSync = { sync, iconPath };
})(window);
