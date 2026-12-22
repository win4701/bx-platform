(() => {
  const V = "20261222-corefix1";
  const LINKS = [
    ["Portal", "/index.html"],
    ["BX Explorer", "/bx-explorer/explorer.html"],
    ["BX Wallet", "/bx-wallet/wallet.html"],
    ["BX Validator", "/bx-validator/validator.html"],
    ["BX Chain", "/bx-chain/chain.html"],
    ["BX Bridge", "/bx-bridge/bridge.html"],
    ["BX Governance", "/bx-governance/governance.html"],
    ["BX Launchpad", "/bx-launchpad/launchpad.html"],
    ["BX Identity", "/bx-identity/identity.html"],
    ["BX Deploy", "/bx-deploy/deploy.html"],
    ["BX Docs", "/bx-docs/docs.html"]
  ];

  function fixBxIcons() {
    const candidates = document.querySelectorAll("div, span, a");
    candidates.forEach((el) => {
      if (el.dataset.bxsBxFixed === "1" || el.querySelector("img, svg")) return;
      const t = (el.textContent || "").trim().toUpperCase();
      if (t !== "BX" && t !== "BXS") return;
      if (el.closest("header, nav, .bxs-drawer, .bxs-search-results")) return;

      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.width > 80 || r.height < 24 || r.height > 80) return;

      el.dataset.bxsBxFixed = "1";
      el.innerHTML = `<img class="bxs-token-icon bxs-token-icon--lg" src="/assets/tokens/bx.svg?v=${V}" alt="BX" onerror="this.onerror=null;this.src='/assets/icons/logo.png?v=${V}';" />`;
    });
  }

  function ensureDrawer() {
    if (document.getElementById("bxs-drawer")) return;
    const backdrop = document.createElement("div");
    backdrop.id = "bxs-drawer-backdrop";
    backdrop.className = "bxs-drawer-backdrop";

    const drawer = document.createElement("aside");
    drawer.id = "bxs-drawer";
    drawer.className = "bxs-drawer";
    drawer.innerHTML = `
      <div class="bxs-drawer__head">
        <span>BXS Network</span>
        <button type="button" class="bxs-drawer__close" aria-label="Close">✕</button>
      </div>
      <nav class="bxs-drawer__nav">
        ${LINKS.map(([label, href]) => `<a class="bxs-drawer__link${location.pathname.endsWith(href) ? " is-active" : ""}" href="${href}">${label}</a>`).join("")}
      </nav>
    `;

    const close = () => {
      drawer.classList.remove("is-open");
      backdrop.classList.remove("is-open");
    };
    backdrop.addEventListener("click", close);
    drawer.querySelector(".bxs-drawer__close").addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.body.append(backdrop, drawer);
  }

  function bindMenuCapture() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("button, [role='button'], a");
      if (!btn) return;
      const header = btn.closest("header, .site-header, .topbar, .navbar");
      if (!header) return;

      const meta = `${btn.getAttribute("aria-label") || ""} ${btn.className || ""} ${btn.textContent || ""}`.toLowerCase();
      const isLogin = /login|sign\s*in|دخول/.test(meta);
      const isLang = /lang|translate|ترجم/.test(meta);
      const isMenu = /menu|hamburger|drawer|nav-toggle|sidebar/.test(meta) || (!isLogin && !isLang && btn.tagName === "BUTTON" && btn.querySelector("svg"));

      if (!isMenu) return;
      const href = btn.getAttribute("href");
      if (href && !href.startsWith("#") && !href.startsWith("javascript:")) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      ensureDrawer();
      const drawer = document.getElementById("bxs-drawer");
      const backdrop = document.getElementById("bxs-drawer-backdrop");
      const open = !drawer.classList.contains("is-open");
      drawer.classList.toggle("is-open", open);
      backdrop.classList.toggle("is-open", open);
    }, true);
  }

  function boot() {
    ensureDrawer();
    bindMenuCapture();
    fixBxIcons();
    const obs = new MutationObserver(() => fixBxIcons());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
