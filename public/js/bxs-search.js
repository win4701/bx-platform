(() => {
  const ROUTES = [
    { key: "explorer", label: "BX Explorer", path: "/bx-explorer/", tags: ["bx", "block", "tx", "explorer", "scan"] },
    { key: "wallet", label: "BX Wallet", path: "/bx-wallet/", tags: ["wallet", "balance", "address", "bx", "eubx", "str", "usdc", "usdt"] },
    { key: "chain", label: "BX Chain", path: "/bx-chain/", tags: ["chain", "rpc", "node", "bx-pos", "gas"] },
    { key: "bridge", label: "BX Bridge", path: "/bx-bridge/", tags: ["bridge", "bnb", "eth", "btc", "usdc", "usdt"] },
    { key: "validator", label: "BX Validator", path: "/bx-validator/", tags: ["validator", "staking", "pos"] },
    { key: "governance", label: "BX Governance", path: "/bx-governance/", tags: ["governance", "dao", "vote"] },
    { key: "launchpad", label: "BX Launchpad", path: "/bx-launchpad/", tags: ["launchpad", "sale", "ido"] },
    { key: "identity", label: "BX Identity", path: "/bx-identity/", tags: ["identity", "kyc", "did"] },
    { key: "deploy", label: "BX Deploy", path: "/bx-deploy/", tags: ["deploy", "templates", "8545"] },
    { key: "docs", label: "BX Docs", path: "/bx-docs/", tags: ["docs", "api", "iso20022"] }
  ];

  function findInputAndButton() {
    const input =
      document.querySelector(".search-input") ||
      document.querySelector('input[type="search"]') ||
      document.querySelector("#searchInput") ||
      document.querySelector('input[placeholder*="Search" i]');
    const form = input ? input.closest("form") : document.querySelector("form");
    const btn =
      (form && form.querySelector('button[type="submit"], .search-btn')) ||
      document.querySelector(".search-btn") ||
      document.querySelector("#searchBtn");
    return { input, form, btn };
  }

  function ensureResultsBox(input) {
    let box = document.getElementById("bxsSearchResults");
    if (box) return box;
    const anchor = input.closest(".search-box, .search-bar, .hero-search, form") || input.parentElement;
    box = document.createElement("div");
    box.id = "bxsSearchResults";
    box.style.cssText = [
      "margin-top:8px",
      "border-radius:12px",
      "border:1px solid rgba(34,193,195,0.35)",
      "background:#043840",
      "color:#f4f8f8",
      "padding:8px",
      "display:none",
      "z-index:50"
    ].join(";");
    anchor.appendChild(box);
    return box;
  }

  function renderMatches(box, query, walletSummary) {
    const q = query.trim().toLowerCase();
    const matches = ROUTES.filter(
      (r) => !q || r.label.toLowerCase().includes(q) || r.tags.some((t) => t.includes(q))
    );

    const rows = [];
    if (/^0x[a-fA-F0-9]{40}$/.test(query.trim())) {
      const st = walletSummary ? `${walletSummary.status} · tx:${walletSummary.txCount ?? "—"}` : "جاري الفحص...";
      rows.push(
        `<a href="/bx-wallet/?address=${encodeURIComponent(query.trim())}" style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:8px;color:#e8f9fa;text-decoration:none;background:rgba(34,193,195,0.12);margin-bottom:6px;">` +
          `<span>Address: ${query.trim()}</span><span>${st}</span></a>`
      );
    }

    if (/^0x[a-fA-F0-9]{64}$/.test(query.trim()) || /^\d+$/.test(query.trim())) {
      rows.push(
        `<a href="/bx-explorer/?q=${encodeURIComponent(query.trim())}" style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:8px;color:#e8f9fa;text-decoration:none;background:rgba(34,193,195,0.12);margin-bottom:6px;">` +
          `<span>Block / Tx: ${query.trim()}</span><span>Open Explorer →</span></a>`
      );
    }

    for (const r of matches.slice(0, 5)) {
      rows.push(
        `<a href="${r.path}?q=${encodeURIComponent(query.trim())}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;color:#f4f8f8;text-decoration:none;border-bottom:1px solid rgba(255,255,255,0.06);">` +
          `<span><strong>${r.label}</strong></span><span style="color:#7ce8e8;font-size:0.82rem;">Open →</span></a>`
      );
    }

    if (!rows.length) {
      rows.push(`<div style="padding:8px 10px;color:#9bbec2;font-size:0.85rem;">لا توجد نتائج مطابقة لـ "${query}"</div>`);
    }

    box.innerHTML = rows.join("");
    box.style.display = "block";
  }

  async function executeSearch(query, box) {
    const trimmed = query.trim();
    if (!trimmed) {
      box.style.display = "none";
      return;
    }
    renderMatches(box, trimmed, null);

    if (/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      try {
        const res = await fetch(`/api/wallets/summary?address=${encodeURIComponent(trimmed)}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          renderMatches(box, trimmed, data);
        }
      } catch (_) {}
    }
  }

  function init() {
    const { input, form, btn } = findInputAndButton();
    if (!input) return;
    const box = ensureResultsBox(input);

    const trigger = (e) => {
      if (e) e.preventDefault();
      executeSearch(input.value, box);
    };

    if (form && !form.dataset.bxsSearchBound) {
      form.dataset.bxsSearchBound = "1";
      form.addEventListener("submit", trigger);
    }
    if (btn && !btn.dataset.bxsSearchBound) {
      btn.dataset.bxsSearchBound = "1";
      btn.addEventListener("click", trigger);
    }
    if (!input.dataset.bxsSearchBound) {
      input.dataset.bxsSearchBound = "1";
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") trigger(e);
      });
      input.addEventListener("input", () => {
        const v = input.value.trim();
        if (v.length >= 2) executeSearch(v, box);
        else box.style.display = "none";
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
