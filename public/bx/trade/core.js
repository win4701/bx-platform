/* Shared Bloxio helpers. Does not create or replace window.MARKET. */
(function (root) {
  "use strict";
  const BX = root.BLOXIOTrade = root.BLOXIOTrade || {};
  BX.version = "2.0.0";
  BX.escapeHTML = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char];
    });
  };
  BX.normalizePair = function (value) {
    return String(value || "").trim().toUpperCase().replace("/", "_").replace(/-/g, "_");
  };
  BX.displayPair = function (value) { return BX.normalizePair(value).replace("_", "/"); };
  BX.emit = function (name, detail) {
    root.document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  };
  BX.formatPrice = function (value, digits) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return "—";
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: Number.isInteger(digits) ? digits : 8
    }).format(number);
  };
})(window);
