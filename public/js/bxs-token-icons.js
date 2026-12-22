(() => {
  const V = "20261222-tokens1";
  const TOKENS = new Set(["bnb", "btc", "bx", "eth", "eubx", "usdc", "usdt"]);
  const BASE = "/assets/tokens";

  function iconUrl(symbol) {
    const key = TOKENS.has(symbol) ? symbol : "bx";
    return `${BASE}/${key}.svg?v=${V}`;
  }

  function makeImg(symbol, sizeClass = "") {
    const img = document.createElement("img");
    img.className = `bxs-token-icon ${sizeClass}`.trim();
    img.src = iconUrl(symbol);
    img.alt = symbol.toUpperCase();
    img.loading = "lazy";
    img.decoding = "async";
    img.dataset.bxsTokenApplied = "1";
    img.onerror = () => {
      if (!img.dataset.bxsFallback) {
        img.dataset.bxsFallback = "1";
        img.src = `${BASE}/bx.svg?v=${V}`;
      }
    };
    return img;
  }

  function normalizeExistingImages(root) {
    root.querySelectorAll("img").forEach((img) => {
      const src = (img.getAttribute("src") || "").toLowerCase();
      const match = src.match(/\/(?:assets\/)?tokens\/([a-z0-9]+)\.(?:svg|png|webp)/i);
      if (match) {
        const sym = match[1].toLowerCase();
        img.classList.add("bxs-token-icon");
        if (TOKENS.has(sym)) {
          img.src = iconUrl(sym);
          img.alt = sym.toUpperCase();
        }
        img.onerror = () => {
          if (!img.dataset.bxsFallback) {
            img.dataset.bxsFallback = "1";
            img.src = `${BASE}/bx.svg?v=${V}`;
          }
        };
      }
    });
  }

  function hydrateExplicitSlots(root) {
    root.querySelectorAll("[data-token], [data-asset], [data-coin]").forEach((el) => {
      if (el.dataset.bxsTokenHydrated === "1") return;
      const raw = (el.dataset.token || el.dataset.asset || el.dataset.coin || "").trim().toLowerCase();
      if (!raw) return;
      const sym = raw === "bxs" ? "bx" : raw;
      if (!TOKENS.has(sym)) return;

      el.dataset.bxsTokenHydrated = "1";
      const existing = el.querySelector("img");
      if (existing) {
        existing.src = iconUrl(sym);
        existing.classList.add("bxs-token-icon");
      } else {
        el.prepend(makeImg(sym, el.classList.contains("badge") ? "bxs-token-icon--sm" : ""));
      }
    });
  }

  function hydrateStandaloneBadges(root) {
    root.querySelectorAll(".token-badge, .coin-badge, .asset-badge, .badge, span, strong").forEach((el) => {
      if (el.dataset.bxsTokenHydrated === "1" || el.querySelector("img")) return;
      if (el.closest("header, nav, .bxs-search-results, script, style, textarea, input")) return;
      const txt = (el.textContent || "").trim().toLowerCase();
      const sym = txt === "bxs" ? "bx" : txt;
      if (!TOKENS.has(sym)) return;

      el.dataset.bxsTokenHydrated = "1";
      el.classList.add("bxs-token-pill");
      el.prepend(makeImg(sym, "bxs-token-icon--sm"));
    });
  }

  function run(root = document) {
    normalizeExistingImages(root);
    hydrateExplicitSlots(root);
    hydrateStandaloneBadges(root);
  }

  document.addEventListener("DOMContentLoaded", () => {
    run(document);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) run(node);
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();
