(() => {
  const TOKENS = {
    bx: "/assets/tokens/bx.svg",
    bnb: "/assets/tokens/bnb.svg",
    btc: "/assets/tokens/btc.svg",
    eth: "/assets/tokens/eth.svg",
    eubx: "/assets/tokens/eubx.svg",
    str: "/assets/tokens/str.svg",
    usdc: "/assets/tokens/usdc.svg",
    usdt: "/assets/tokens/usdt.svg",
    wexb: "/assets/tokens/bx.svg"
  };

  window.BXS_TOKENS = {
    url(symbol, version = "20261220") {
      const key = String(symbol || "bx").toLowerCase().replace(/[^a-z0-9]/g, "");
      const base = TOKENS[key] || TOKENS.bx;
      return `${base}?v=${version}`;
    },
    img(symbol, alt = "") {
      const img = document.createElement("img");
      img.className = "bxs-token-img";
      img.alt = alt || String(symbol || "BX").toUpperCase();
      img.loading = "eager";
      img.decoding = "async";
      img.src = this.url(symbol);
      img.addEventListener("error", () => {
        if (!img.dataset.fallbackApplied) {
          img.dataset.fallbackApplied = "1";
          img.src = this.url("bx");
        }
      });
      return img;
    }
  };
})();
