(() => {
  const ROUTES = {
    wallet:       "/bx-wallet/wallet.html?tab=overview",
    wallets:      "/bx-wallet/wallet.html?tab=overview",
    address:      "/bx-wallet/wallet.html?tab=addresses",
    addresses:    "/bx-wallet/wallet.html?tab=addresses",
    block:        "/bx-explorer/explorer.html?tab=blocks",
    blocks:       "/bx-explorer/explorer.html?tab=blocks",
    tx:           "/bx-explorer/explorer.html?tab=transactions",
    txns:         "/bx-explorer/explorer.html?tab=transactions",
    transaction:  "/bx-explorer/explorer.html?tab=transactions",
    transactions: "/bx-explorer/explorer.html?tab=transactions",
    supply:       "/bx-chain/chain.html?tab=tokenomics",
    totalsupply:  "/bx-chain/chain.html?tab=tokenomics",
    marketcap:    "/bx-chain/chain.html?tab=marketcap",
    price:        "/bx-chain/chain.html?tab=marketcap",
    gas:          "/bx-chain/chain.html?tab=gas",
    validator:    "/bx-validator/validator.html",
    validators:   "/bx-validator/validator.html",
    bridge:       "/bx-bridge/bridge.html",
    governance:   "/bx-governance/governance.html",
    launchpad:    "/bx-launchpad/launchpad.html",
    identity:     "/bx-identity/identity.html",
    deploy:       "/bx-deploy/deploy.html",
    docs:         "/bx-docs/docs.html"
  };

  function resolveTarget(el) {
    const explicit = (el.dataset.viewDetails || el.dataset.bxsTarget || "").trim().toLowerCase();
    if (explicit) {
      if (explicit.startsWith("/")) return explicit;
      if (ROUTES[explicit]) return appendLiveParam(ROUTES[explicit], explicit);
    }

    const card = el.closest(".card, .stat-card, .metric-card, .module-card, section, article, div") || el.parentElement;
    const text = `${el.textContent || ""} ${card?.textContent || ""}`.toLowerCase();

    for (const [key, url] of Object.entries(ROUTES)) {
      if (new RegExp(`\\b${key}\\b`, "i").test(text)) {
        return appendLiveParam(url, key);
      }
    }
    return "/bx-explorer/explorer.html";
  }

  function appendLiveParam(url, key) {
    const t = window.__BXS_TELEMETRY__;
    if (!t) return url;
    if ((key === "block" || key === "blocks") && t.blocks?.latest) {
      return `${url}${url.includes("?") ? "&" : "?"}block=${encodeURIComponent(t.blocks.latest)}`;
    }
    if ((key === "supply" || key === "totalsupply") && t.wallet?.circulating) {
      return `${url}${url.includes("?") ? "&" : "?"}supply=${encodeURIComponent(t.wallet.circulating)}`;
    }
    return url;
  }

  function wireViewDetails() {
    const candidates = document.querySelectorAll(
      '[data-view-details], a, button, .view-details, .bxs-view-details'
    );

    candidates.forEach((el) => {
      const label = (el.textContent || "").trim();
      const isMatch =
        el.hasAttribute("data-view-details") ||
        el.classList.contains("view-details") ||
        el.classList.contains("bxs-view-details") ||
        /^view\s*details?$/i.test(label) ||
        /^عرض\s*التفاصيل$/.test(label);

      if (!isMatch || el.dataset.bxsDetailsWired === "1") return;
      el.dataset.bxsDetailsWired = "1";

      const target = resolveTarget(el);
      if (el.tagName === "A") {
        const href = el.getAttribute("href");
        if (!href || href === "#" || href.startsWith("javascript:")) {
          el.setAttribute("href", target);
        }
      } else {
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => {
          e.preventDefault();
          window.location.href = resolveTarget(el);
        });
      }

      el.classList.add("bxs-view-details-link");
    });
  }

  function applyQueryContext() {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const block = params.get("block");
    const q = params.get("q") || params.get("tx");

    if (tab) {
      const btn = document.querySelector(`[data-tab="${tab}"], [href="#${tab}"]`);
      if (btn) btn.click();
    }
    if (block || q) {
      const searchInput = document.querySelector(
        'input[type="search"], input[name*="search" i], input[id*="search" i], input[placeholder*="search" i]'
      );
      if (searchInput && !searchInput.value) {
        searchInput.value = block || q;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    wireViewDetails();
    applyQueryContext();
  });

  window.addEventListener("bxs:telemetry", () => {
    document.querySelectorAll("[data-bxs-details-wired='1']").forEach((el) => {
      if (el.tagName === "A") {
        const next = resolveTarget(el);
        if (next) el.setAttribute("href", next);
      }
    });
  });
})();
