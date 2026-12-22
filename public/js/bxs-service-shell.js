(() => {
  const SERVICES = [
    { key: "portal", label: "Portal", href: "/index.html", icon: "grid" },
    { key: "explorer", label: "Explorer", href: "/bx-explorer/explorer.html", icon: "search" },
    { key: "wallet", label: "Wallet", href: "/bx-wallet/wallet.html", icon: "wallet" },
    { key: "validator", label: "Validator", href: "/bx-validator/validator.html", icon: "shield" },
    { key: "chain", label: "Chain", href: "/bx-chain/chain.html", icon: "link" },
    { key: "bridge", label: "Bridge", href: "/bx-bridge/bridge.html", icon: "bridge" },
    { key: "governance", label: "Governance", href: "/bx-governance/governance.html", icon: "gov" },
    { key: "launchpad", label: "Launchpad", href: "/bx-launchpad/launchpad.html", icon: "rocket" },
    { key: "identity", label: "Identity", href: "/bx-identity/identity.html", icon: "id" },
    { key: "deploy", label: "Deploy", href: "/bx-deploy/deploy.html", icon: "code" },
    { key: "docs", label: "Docs", href: "/bx-docs/docs.html", icon: "book" }
  ];

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h2"/><path d="M3 10h18"/>',
    shield: '<path d="M12 2l8 4v6c0 5-3.4 9.7-8 11-4.6-1.3-8-6-8-11V6l8-4z"/><polyline points="9 12 11 14 15 10"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.5 4.4"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 1 0 7.07 7.07L12.5 19.6"/>',
    bridge: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    gov: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-8h6v8"/>',
    rocket: '<path d="M5 19l4-1 9-9a4 4 0 0 0-5-5L4 15l1 4z"/><path d="M14 6l4 4"/>',
    id: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'
  };

  function svgIcon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.grid}</svg>`;
  }

  function ensureStylesheet(href) {
    if ([...document.styleSheets].some((s) => (s.href || "").includes(href))) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `${href}?v=20261224`;
    document.head.appendChild(link);
  }

  function normalizeServiceNav() {
    const path = window.location.pathname;
    const navList = document.getElementById("navLinks");
    if (navList) {
      navList.innerHTML = SERVICES.map((s) => {
        const active = path.endsWith(s.href) || (s.key === "portal" && (path === "/" || path === "/index.html"));
        return `<li><a href="${s.href}" class="${active ? "is-active" : ""}">${svgIcon(s.icon)}<span>${s.label}</span></a></li>`;
      }).join("");
    }
    document.querySelectorAll("main, .main-content").forEach((el) => el.classList.add("bxs-service-frame"));
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureStylesheet("/css/bxs-global.css");
    normalizeServiceNav();
  });
})();
