(() => {
  const API = "/api/search";
  const LOCAL_FALLBACK = [
    { type: "service", title: "BX Explorer", subtitle: "Blocks, transactions & live lookup", href: "/bx-explorer/explorer.html" },
    { type: "service", title: "BX Wallet", subtitle: "Addresses, balances & transfers", href: "/bx-wallet/wallet.html" },
    { type: "service", title: "BX Bridge", subtitle: "USDT & cross-chain routes", href: "/bx-bridge/bridge.html" },
    { type: "service", title: "BX Validator", subtitle: "Nodes & staking", href: "/bx-validator/validator.html" },
    { type: "service", title: "BX Docs", subtitle: "API & ISO 20022", href: "/bx-docs/docs.html" }
  ];

  function findSearchBoxes() {
    const inputs = [...document.querySelectorAll(
      'input[type="search"], input[name*="search" i], input[id*="search" i], input[placeholder*="search" i], input[placeholder*="بحث" i]'
    )];
    return [...new Set(inputs)].filter((el) => !el.dataset.bxsSearchBound);
  }

  function ensureDropdown(input) {
    const host = input.closest("form, .search-box, .search-wrap, .search-bar") || input.parentElement;
    if (!host) return null;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";

    let panel = host.querySelector(".bxs-search-results");
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "bxs-search-results";
      panel.setAttribute("role", "listbox");
      host.appendChild(panel);
    }
    return { host, panel };
  }

  function renderResults(panel, query, items) {
    if (!items || !items.length) {
      panel.innerHTML = `<div class="bxs-search-empty">No matching results for "${escapeHtml(query)}"</div>`;
      panel.classList.add("is-open");
      return;
    }
    panel.innerHTML = items.map((it) => `
      <a class="bxs-search-item" href="${escapeAttr(it.href || "/bx-explorer/explorer.html")}">
        <span class="bxs-search-badge">${escapeHtml(String(it.type || "item").toUpperCase())}</span>
        <span class="bxs-search-meta">
          <strong>${escapeHtml(it.title || "")}</strong>
          <small>${escapeHtml(it.subtitle || "")}</small>
        </span>
      </a>
    `).join("");
    panel.classList.add("is-open");
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/javascript:/gi, "");
  }

  async function queryBackend(q) {
    try {
      const res = await fetch(`${API}?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP");
      const data = await res.json();
      if (Array.isArray(data.results)) return data.results;
    } catch (_) {}
    const ql = q.toLowerCase();
    const filtered = LOCAL_FALLBACK.filter((x) => x.title.toLowerCase().includes(ql) || x.subtitle.toLowerCase().includes(ql));
    return filtered.length ? filtered : [{ type: "explorer", title: `Search "${q}"`, subtitle: "Open in BX Explorer", href: `/bx-explorer/explorer.html?q=${encodeURIComponent(q)}` }];
  }

  function bindInput(input) {
    input.dataset.bxsSearchBound = "1";
    const ctx = ensureDropdown(input);
    if (!ctx) return;
    const { host, panel } = ctx;

    let timer = null;
    const runSearch = async (navigateFirst = false) => {
      const q = input.value.trim();
      const items = await queryBackend(q);
      if (navigateFirst && q) {
        const isLookup = /^(0x[a-fA-F0-9]{40,64}|\d+)$/.test(q);
        const target = isLookup ? `/bx-explorer/explorer.html?q=${encodeURIComponent(q)}` : (items[0]?.href || `/bx-explorer/explorer.html?q=${encodeURIComponent(q)}`);
        window.location.href = target;
        return;
      }
      renderResults(panel, q, items);
    };

    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(false), 180);
    });

    input.addEventListener("focus", () => runSearch(false));

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runSearch(true);
      } else if (e.key === "Escape") {
        panel.classList.remove("is-open");
      }
    });

    const form = input.closest("form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        runSearch(true);
      });
    }

    const btn = host.querySelector('button, [type="submit"], .search-btn, .lens-btn');
    if (btn && btn !== input) {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        runSearch(true);
      });
    }

    document.addEventListener("click", (e) => {
      if (!host.contains(e.target)) panel.classList.remove("is-open");
    });
  }

  function init() {
    findSearchBoxes().forEach(bindInput);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
