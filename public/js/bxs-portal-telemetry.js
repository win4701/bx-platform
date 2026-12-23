(() => {
  const LANGUAGES = [
    { code: "en", name: "English", dir: "ltr" },
    { code: "ar", name: "العربية", dir: "rtl" },
    { code: "fr", name: "Français", dir: "ltr" },
    { code: "es", name: "Español", dir: "ltr" },
    { code: "de", name: "Deutsch", dir: "ltr" },
    { code: "tr", name: "Türkçe", dir: "ltr" },
    { code: "zh", name: "中文", dir: "ltr" },
    { code: "ja", name: "日本語", dir: "ltr" },
    { code: "ko", name: "한국어", dir: "ltr" },
    { code: "ru", name: "Русский", dir: "ltr" }
  ];

  const I18N = {
    en: {
      searchPlaceholder: "Search block / tx hash / address / validator / did:bx:...",
      clear: "Clear", filterAll: "All", filterBlock: "Block", filterTx: "Tx",
      filterAddress: "Address", filterValidator: "Validator", metricHeight: "Height",
      metricTps: "TPS", metricValidators: "Validators", metricFinality: "Finality",
      statusOnline: "ONLINE", liveBlockRibbon: "Live Block Ribbon", liveStream: "LIVE",
      paused: "PAUSED", flowLedger: "Flow Ledger", records: "records",
      noResults: "No matching telemetry records found.", ecosystemNodes: "BXS Ecosystem Nodes",
      footerBrand: "BxScan · BXS Network Architectural Telemetry", blockDetails: "Block Details",
      txDetails: "Transaction Flow Details", nodeDetails: "Ecosystem Module", labelHash: "Hash",
      labelTimestamp: "Timestamp", labelTxCount: "Transactions", labelValidator: "Validator",
      labelGasUsed: "Gas Used", labelFrom: "From", labelTo: "To", labelAmount: "Amount",
      labelStatus: "Status", labelFee: "Fee", labelType: "Type", confirmed: "Confirmed",
      copy: "Copy", copied: "Copied to clipboard", agoSuffix: "s ago", minAgoSuffix: "m ago",
      txUnit: "TXs", openModule: "Open Module",
      nodes: {
        explorer: "Explorer", wallet: "Wallet", validator: "Validator", chain: "Chain",
        bridge: "Bridge", governance: "Governance", launchpad: "Launchpad", identity: "Identity",
        deploy: "Deploy", docs: "Docs"
      }
    },
    ar: {
      searchPlaceholder: "ابحث برقم الكتلة / تجزئة المعاملة / العنوان / المدقق / did:bx:...",
      clear: "مسح", filterAll: "الكل", filterBlock: "كتلة", filterTx: "معاملة",
      filterAddress: "عنوان", filterValidator: "مدقق", metricHeight: "الارتفاع",
      metricTps: "معاملة/ث", metricValidators: "المدققون", metricFinality: "النهائية",
      statusOnline: "متصل", liveBlockRibbon: "شريط الكتل الحي", liveStream: "مباشر",
      paused: "متوقف", flowLedger: "سجل التدفق", records: "سجلات",
      noResults: "لا توجد سجلات مطابقة للبحث.", ecosystemNodes: "عُقد منظومة BXS",
      footerBrand: "BxScan · القياس الهندسي لشبكة BXS", blockDetails: "تفاصيل الكتلة",
      txDetails: "تفاصيل تدفق المعاملة", nodeDetails: "وحدة المنظومة", labelHash: "التجزئة",
      labelTimestamp: "الوقت", labelTxCount: "المعاملات", labelValidator: "المدقق",
      labelGasUsed: "الغاز المستخدم", labelFrom: "من", labelTo: "إلى", labelAmount: "المبلغ",
      labelStatus: "الحالة", labelFee: "الرسوم", labelType: "النوع", confirmed: "مؤكدة",
      copy: "نسخ", copied: "تم النسخ بنجاح", agoSuffix: "ث", minAgoSuffix: "د",
      txUnit: "معاملة", openModule: "فتح الخدمة",
      nodes: {
        explorer: "المستكشف", wallet: "المحفظة", validator: "المدقق", chain: "الشبكة",
        bridge: "الجسر", governance: "الحوكمة", launchpad: "الإطلاق", identity: "الهوية",
        deploy: "النشر", docs: "التوثيق"
      }
    }
  };

  const ECOSYSTEM_MODULES = [
    { key: "explorer", path: "/bx-explorer/explorer.html", icon: '<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/>' },
    { key: "wallet", path: "/bx-wallet/wallet.html", icon: '<rect x="3" y="6" width="18" height="13" rx="1"/><path d="M16 12h2M3 10h18"/>' },
    { key: "validator", path: "/bx-validator/validator.html", icon: '<path d="M12 2l8 4v6c0 5-3.4 9.7-8 11-4.6-1.3-8-6-8-11V6l8-4z"/><polyline points="9 12 11 14 15 10"/>' },
    { key: "chain", path: "/bx-chain/chain.html", icon: '<path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.5 4.4"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 1 0 7.07 7.07L12.5 19.6"/>' },
    { key: "bridge", path: "/bx-bridge/bridge.html", icon: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>' },
    { key: "governance", path: "/bx-governance/governance.html", icon: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-8h6v8"/>' },
    { key: "launchpad", path: "/bx-launchpad/launchpad.html", icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
    { key: "identity", path: "/bx-identity/identity.html", icon: '<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="11" r="2.5"/><path d="M14 10h4M14 14h4"/>' },
    { key: "deploy", path: "/bx-deploy/deploy.html", icon: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>' },
    { key: "docs", path: "/bx-docs/docs.html", icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' }
  ];

  const STORAGE_LANG_KEY = "bxs_portal_lang";
  let currentLang = "en";
  let currentFilter = "all";
  let searchQuery = "";
  let isLive = true;
  let latestHeight = 45892104;

  const blocks = [
    { height: 45892104, hash: "0x9f3a81e2c4b07d112a6c99e4b102f8d7a11c3e2b", txCount: 142, validator: "BXS-Node-01", gasUsed: "12,480,210", ageSec: 3, fresh: false },
    { height: 45892103, hash: "0x7c12b4a9d001e3f5b821c0a9d4e7f2b1c8a9e0f1", txCount: 98,  validator: "BXS-Node-07", gasUsed: "9,120,440",  ageSec: 6, fresh: false },
    { height: 45892102, hash: "0x4e88c2d1f9b0a334e7c6d5b4a3f2e1d0c9b8a7f6", txCount: 164, validator: "BXS-Node-03", gasUsed: "14,910,000", ageSec: 9, fresh: false },
    { height: 45892101, hash: "0x2a11f9e8d7c6b5a4039281706f5e4d3c2b1a0987", txCount: 112, validator: "BXS-Node-12", gasUsed: "10,004,310", ageSec: 12, fresh: false },
    { height: 45892100, hash: "0x6d54c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2", txCount: 87,  validator: "BXS-Node-05", gasUsed: "7,890,115",  ageSec: 15, fresh: false }
  ];

  const txs = [
    { hash: "0x8f4c19a0e2b1d4c87f00a1b2c3d4e5f69a12", type: "Transfer", from: "0x8f4c...9a12", to: "0x31a9...4f21", amount: "250.00 BX", fee: "0.0012 BX", ageSec: 3 },
    { hash: "0x2b7e44c80192d3e4f5a6b7c8d9e0f1a24c80", type: "Stake",    from: "0x2b7e...4c80", to: "BXS-Node-01",   amount: "42.50 BX",  fee: "0.0009 BX", ageSec: 8 },
    { hash: "0x91ad7f05c4b3a291807f6e5d4c3b2a197f05", type: "Bridge",   from: "0x91ad...7f05", to: "0x0f2a...88c1", amount: "1,200 BX",  fee: "0.0024 BX", ageSec: 14 },
    { hash: "0x44c199e0a1b2c3d4e5f60718293a4b5c77b0", type: "DID",      from: "did:bx:44c1",   to: "did:bx:77b0",   amount: "0.10 BX",   fee: "0.0004 BX", ageSec: 21 },
    { hash: "0x55d2aa11b2c3d4e5f60718293a4b5c6d91e2", type: "Transfer", from: "0x55d2...91e2", to: "0x88b4...10fa", amount: "84.00 BX",  fee: "0.0011 BX", ageSec: 29 },
    { hash: "0x10a9bb22c3d4e5f60718293a4b5c6d7e3f44", type: "Validator",from: "BXS-Node-07",   to: "0x66c1...2e09", amount: "18.75 BX",  fee: "0.0008 BX", ageSec: 38 }
  ];

  const t = (k) => (I18N[currentLang] && I18N[currentLang][k]) || I18N.en[k] || k;
  const nodeLabel = (k) => (I18N[currentLang]?.nodes?.[k]) || I18N.en.nodes[k] || k;

  function formatAge(sec) {
    if (sec < 60) return currentLang === "ar" ? `منذ ${sec}${t("agoSuffix")}` : `${sec}${t("agoSuffix")}`;
    const m = Math.floor(sec / 60);
    return currentLang === "ar" ? `منذ ${m}${t("minAgoSuffix")}` : `${m}${t("minAgoSuffix")}`;
  }

  function showToast(msg) {
    const toast = document.getElementById("bxs-toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(window.__bxsToastTimer);
    window.__bxsToastTimer = setTimeout(() => toast.classList.remove("is-visible"), 1500);
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast(t("copied"));
  }

  function randomHex(len) {
    const chars = "0123456789abcdef";
    let out = "0x";
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  async function tryLiveBackendSync() {
    for (const url of ["/api/telemetry", "/health"]) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const data = await res.json();
        const height = Number(data?.height ?? data?.blockHeight);
        if (Number.isFinite(height) && height > 0) {
          latestHeight = height;
          const el = document.getElementById("telemetry-height");
          if (el) el.innerHTML = `<bdi>${latestHeight.toLocaleString("en-US")}</bdi>`;
        }
        return;
      } catch (_) {}
    }
  }

  function renderLanguageDropdown() {
    const dd = document.getElementById("lang-dropdown");
    if (!dd) return;
    dd.innerHTML = LANGUAGES.map((l) => `
      <button type="button" data-lang="${l.code}" class="${l.code === currentLang ? "is-active" : ""}">
        <span>${l.name}</span>
        <span class="mono">${l.code.toUpperCase()}</span>
      </button>
    `).join("");
  }

  function renderBlockRibbon() {
    const ribbon = document.getElementById("block-ribbon");
    if (!ribbon) return;
    const filtered = blocks.filter((b) => {
      if (currentFilter !== "all" && currentFilter !== "block" && currentFilter !== "validator") return true;
      if (!searchQuery) return true;
      return String(b.height).includes(searchQuery) || b.hash.toLowerCase().includes(searchQuery) || b.validator.toLowerCase().includes(searchQuery);
    });
    ribbon.innerHTML = filtered.length ? filtered.map((b, idx) => `
      <button type="button" data-h="${b.height}" class="bxs-ribbon-node chamfer ${b.fresh ? "block-fresh" : ""}">
        <div class="bxs-ribbon-node__top"><span class="mono">#${String(b.height).slice(-6)}</span><i></i></div>
        <div class="bxs-ribbon-node__val mono"><bdi>${b.validator}</bdi></div>
        <div class="bxs-ribbon-node__meta mono"><span><bdi>${b.txCount}</bdi> ${t("txUnit")}</span><span><bdi>${formatAge(b.ageSec)}</bdi></span></div>
      </button>${idx < filtered.length - 1 ? `<span class="bxs-link-arrow mono" aria-hidden="true">→</span>` : ""}
    `).join("") : `<div class="bxs-empty mono">${t("noResults")}</div>`;

    ribbon.querySelectorAll(".bxs-ribbon-node").forEach((btn) => {
      btn.addEventListener("click", () => {
        const block = blocks.find((x) => String(x.height) === btn.dataset.h);
        if (block) openDrawer(`${t("blockDetails")} #${block.height}`, [
          [t("metricHeight"), block.height.toLocaleString("en-US"), String(block.height)],
          [t("labelHash"), block.hash, block.hash],
          [t("labelValidator"), block.validator, block.validator],
          [t("labelTxCount"), `${block.txCount} ${t("txUnit")}`],
          [t("labelGasUsed"), block.gasUsed],
          [t("labelTimestamp"), formatAge(block.ageSec)],
          [t("labelStatus"), t("confirmed")]
        ]);
      });
    });
  }

  function renderFlowLedger() {
    const list = document.getElementById("flow-ledger-list");
    const countEl = document.getElementById("ledger-count");
    if (!list) return;
    const filtered = txs.filter((tx) => {
      const okChip = currentFilter === "all" || currentFilter === "tx"
        || (currentFilter === "address" && (tx.from.startsWith("0x") || tx.to.startsWith("0x")))
        || (currentFilter === "validator" && (tx.from.includes("Node") || tx.to.includes("Node")))
        || (currentFilter === "did" && (tx.from.startsWith("did:") || tx.to.startsWith("did:")));
      if (!okChip) return false;
      if (!searchQuery) return true;
      return tx.hash.toLowerCase().includes(searchQuery) || tx.from.toLowerCase().includes(searchQuery) || tx.to.toLowerCase().includes(searchQuery) || tx.type.toLowerCase().includes(searchQuery);
    });
    if (countEl) countEl.innerHTML = `<bdi>${filtered.length}</bdi> <span>${t("records")}</span>`;
    list.innerHTML = filtered.length ? filtered.map((tx, i) => `
      <button type="button" data-i="${i}" class="bxs-flow-row">
        <span class="bxs-flow-row__main mono">
          <span class="bxs-tag chamfer-sm">${tx.type}</span>
          <bdi>${tx.from}</bdi>
          <span class="bxs-flow-amt chamfer-sm"><bdi>${tx.amount}</bdi></span>
          <span class="bxs-flow-arrow">→</span>
          <bdi>${tx.to}</bdi>
        </span>
        <span class="bxs-flow-row__age mono"><bdi>${formatAge(tx.ageSec)}</bdi></span>
      </button>
    `).join("") : `<div class="bxs-empty mono">${t("noResults")}</div>`;

    list.querySelectorAll(".bxs-flow-row").forEach((row) => {
      row.addEventListener("click", () => {
        const tx = filtered[Number(row.dataset.i)];
        if (tx) openDrawer(t("txDetails"), [
          [t("labelHash"), tx.hash, tx.hash],
          [t("labelType"), tx.type],
          [t("labelFrom"), tx.from, tx.from],
          [t("labelTo"), tx.to, tx.to],
          [t("labelAmount"), tx.amount],
          [t("labelFee"), tx.fee],
          [t("labelTimestamp"), formatAge(tx.ageSec)],
          [t("labelStatus"), t("confirmed")]
        ]);
      });
    });
  }

  function renderEcosystemGrid() {
    const grid = document.getElementById("ecosystem-grid");
    if (!grid) return;
    grid.innerHTML = ECOSYSTEM_MODULES.map((m) => `
      <button type="button" data-key="${m.key}" class="bxs-eco-node chamfer-sm">
        <svg class="bxs-eco-node__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${m.icon}</svg>
        <span>${nodeLabel(m.key)}</span>
      </button>
    `).join("");
    grid.querySelectorAll(".bxs-eco-node").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = ECOSYSTEM_MODULES.find((x) => x.key === btn.dataset.key);
        if (!mod) return;
        openDrawer(t("nodeDetails"), [
          [t("nodeDetails"), nodeLabel(mod.key)],
          ["Route", mod.path, mod.path],
          [t("labelStatus"), t("statusOnline")]
        ], buildServiceUrl(mod.path));
      });
    });
  }

  
  function buildServiceUrl(basePath, extra = {}) {
    const url = new URL(basePath, window.location.origin);
    url.searchParams.set("lang", currentLang);
    if (searchQuery) url.searchParams.set("q", searchQuery);
    if (currentFilter && currentFilter !== "all") url.searchParams.set("filter", currentFilter);
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
    return url.pathname + url.search;
  }

  function openDrawer(title, rows, href = "") {
    const backdrop = document.getElementById("drawer-backdrop");
    const panel = document.getElementById("drawer-panel");
    const dTitle = document.getElementById("drawer-title");
    const dBody = document.getElementById("drawer-body");
    dTitle.textContent = title;
    dBody.innerHTML = rows.map(([k, v, c]) => `
      <div class="bxs-drawer-row">
        <small>${k}</small>
        <div>
          <span class="mono"><bdi>${v}</bdi></span>
          ${c ? `<button type="button" data-copy="${c}" class="bxs-ghost-btn chamfer-sm mono">${t("copy")}</button>` : ""}
        </div>
      </div>
    `).join("") + (href ? `<a href="${href}" class="bxs-action-btn chamfer-sm mono bxs-drawer-cta">${t("openModule")} →</a>` : "");

    dBody.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copyText(b.dataset.copy)));
    backdrop.classList.add("open");
    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop")?.classList.remove("open");
    const panel = document.getElementById("drawer-panel");
    panel?.classList.remove("open");
    panel?.setAttribute("aria-hidden", "true");
  }

  function applyLanguage(code) {
    const meta = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
    currentLang = meta.code;
    try { localStorage.setItem(STORAGE_LANG_KEY, currentLang); } catch (_) {}
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    document.body.dir = meta.dir;
    document.getElementById("current-lang-code").textContent = meta.code.toUpperCase();
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.getElementById("command-search")?.setAttribute("placeholder", t("searchPlaceholder"));
    document.getElementById("live-btn-label").textContent = isLive ? t("liveStream") : t("paused");
    renderLanguageDropdown();
    renderBlockRibbon();
    renderFlowLedger();
    renderEcosystemGrid();
  }

  function bindEvents() {
    const langBtn = document.getElementById("lang-toggle-btn");
    const langDd = document.getElementById("lang-dropdown");
    langBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !langDd.classList.contains("hidden");
      langDd.classList.toggle("hidden", open);
      langBtn.setAttribute("aria-expanded", String(!open));
    });
    langDd?.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-lang]");
      if (!opt) return;
      applyLanguage(opt.dataset.lang);
      langDd.classList.add("hidden");
      langBtn?.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("click", () => {
      langDd?.classList.add("hidden");
      langBtn?.setAttribute("aria-expanded", "false");
    });

    const search = document.getElementById("command-search");
    const clearBtn = document.getElementById("clear-search-btn");
    const submitBtn = document.getElementById("search-submit-btn");
    const runSearch = () => {
      searchQuery = (search?.value || "").trim().toLowerCase();
      clearBtn?.classList.toggle("hidden", !searchQuery);
      renderBlockRibbon();
      renderFlowLedger();
    };
    search?.addEventListener("input", runSearch);
    search?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runSearch();
      }
    });
    submitBtn?.addEventListener("click", runSearch);
    clearBtn?.addEventListener("click", () => {
      if (search) search.value = "";
      searchQuery = "";
      clearBtn.classList.add("hidden");
      renderBlockRibbon();
      renderFlowLedger();
    });

    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        currentFilter = chip.dataset.filter;
        document.querySelectorAll(".filter-chip").forEach((c) => c.classList.toggle("is-active", c === chip));
        renderBlockRibbon();
        renderFlowLedger();
      });
    });

    document.getElementById("toggle-live-btn")?.addEventListener("click", () => {
      isLive = !isLive;
      document.getElementById("live-btn-label").textContent = isLive ? t("liveStream") : t("paused");
      document.getElementById("live-btn-dot")?.classList.toggle("is-paused", !isLive);
    });

    document.getElementById("drawer-backdrop")?.addEventListener("click", closeDrawer);
    document.getElementById("drawer-close-btn")?.addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
  }

  setInterval(() => {
    if (!isLive) return;
    latestHeight += 1;
    blocks.forEach((b) => { b.ageSec += 3; b.fresh = false; });
    blocks.unshift({
      height: latestHeight,
      hash: randomHex(40),
      txCount: Math.floor(80 + Math.random() * 110),
      validator: `BXS-Node-0${Math.floor(1 + Math.random() * 9)}`,
      gasUsed: Math.floor(7000000 + Math.random() * 8000000).toLocaleString("en-US"),
      ageSec: 0,
      fresh: true
    });
    if (blocks.length > 7) blocks.pop();
    txs.forEach((tx) => { tx.ageSec += 3; });
    const tps = (35 + Math.random() * 20).toFixed(1);
    const hEl = document.getElementById("telemetry-height");
    const tEl = document.getElementById("telemetry-tps");
    const bEl = document.getElementById("telemetry-tps-bar");
    if (hEl) hEl.innerHTML = `<bdi>${latestHeight.toLocaleString("en-US")}</bdi>`;
    if (tEl) tEl.innerHTML = `<bdi>${tps} /s</bdi>`;
    if (bEl) bEl.style.width = `${Math.min(100, Number(tps) * 1.6)}%`;
    renderBlockRibbon();
    renderFlowLedger();
  }, 3000);

  let initialLang = "en";
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved)) initialLang = saved;
  } catch (_) {}

  bindEvents();
  applyLanguage(initialLang);
  tryLiveBackendSync();
})();
