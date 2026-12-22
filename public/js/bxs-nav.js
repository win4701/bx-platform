(function () {
  const LANG_KEY = "bxs_lang";
  let lang = localStorage.getItem(LANG_KEY) || "ar";

  const TEXT = {
    ar: {
      dir: "rtl",
      brand: "BXS Network",
      menuEcosystem: "المنظومة ▾",
      menuFinance: "المالية ▾",
      menuDocs: "المطورين ▾",
      langLabel: "العربية ▾",
      items: {
        home: "الرئيسية",
        chain: "الشبكة والإجماع",
        explorer: "مستكشف الكتل",
        bridge: "الجسر العابر للسلاسل",
        identity: "الهوية الرقمية DID",
        governance: "الحوكمة والخزينة",
        launchpad: "منصة الإطلاق",
        docs: "التوثيق و API",
        deploy: "أدوات النشر"
      }
    },
    en: {
      dir: "ltr",
      brand: "BXS Network",
      menuEcosystem: "Ecosystem ▾",
      menuFinance: "Finance ▾",
      menuDocs: "Developers ▾",
      langLabel: "English ▾",
      items: {
        home: "Home",
        chain: "Chain & Consensus",
        explorer: "Block Explorer",
        bridge: "Cross-Chain Bridge",
        identity: "Identity (DID)",
        governance: "Governance & Treasury",
        launchpad: "Launchpad",
        docs: "Docs & API",
        deploy: "Deploy Tools"
      }
    }
  };

  function closeAll() {
    document.querySelectorAll(".bxs-dd.open").forEach((el) => el.classList.remove("open"));
  }

  function applyGlobalLang(next) {
    lang = next === "en" ? "en" : "ar";
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = TEXT[lang].dir;

    const bar = document.getElementById("bxs-global-nav");
    if (bar) bar.innerHTML = renderBarInner();
    bindBarEvents();

    window.dispatchEvent(new CustomEvent("bxs:langchange", { detail: { lang } }));
  }

  function renderBarInner() {
    const t = TEXT[lang];
    return `
      <div class="bxs-bar-inner">
        <a class="bxs-bar-brand" href="/index.html">
          <span class="bxs-bar-mark">BX</span>
          <span>${t.brand}</span>
        </a>
        <div class="bxs-bar-menus">
          <div class="bxs-dd">
            <button type="button" class="bxs-dd-btn">${t.menuEcosystem}</button>
            <div class="bxs-dd-panel">
              <a href="/index.html">${t.items.home}</a>
              <a href="/bx-chain/chain.html">${t.items.chain}</a>
              <a href="/bx-explorer/explorer.html">${t.items.explorer}</a>
              <a href="/bx-bridge/bridge.html">${t.items.bridge}</a>
              <a href="/bx-identity/identity.html">${t.items.identity}</a>
            </div>
          </div>
          <div class="bxs-dd">
            <button type="button" class="bxs-dd-btn">${t.menuFinance}</button>
            <div class="bxs-dd-panel">
              <a href="/bx-governance/governance.html">${t.items.governance}</a>
              <a href="/bx-launchpad/launchpad.html">${t.items.launchpad}</a>
            </div>
          </div>
          <div class="bxs-dd">
            <button type="button" class="bxs-dd-btn">${t.menuDocs}</button>
            <div class="bxs-dd-panel">
              <a href="/bx-docs/docs.html">${t.items.docs}</a>
              <a href="/bx-deploy/deploy.html">${t.items.deploy}</a>
            </div>
          </div>
        </div>
        <div class="bxs-dd">
          <button type="button" class="bxs-dd-btn bxs-lang-btn">${t.langLabel}</button>
          <div class="bxs-dd-panel bxs-lang-panel">
            <button type="button" data-set-lang="ar">العربية</button>
            <button type="button" data-set-lang="en">English</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindBarEvents() {
    document.querySelectorAll("#bxs-global-nav .bxs-dd-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const wrap = btn.closest(".bxs-dd");
        const isOpen = wrap.classList.contains("open");
        closeAll();
        if (!isOpen) wrap.classList.add("open");
      });
    });
    document.querySelectorAll("#bxs-global-nav [data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeAll();
        applyGlobalLang(btn.getAttribute("data-set-lang"));
      });
    });
  }

  // حقن شريط القوائم المنسدلة واللغة في أعلى الصفحات الفرعية (bx-*)
  function mountGlobalBar() {
    if (document.getElementById("bxs-global-nav")) return;
    if (location.pathname === "/" || location.pathname.endsWith("/index.html") && !location.pathname.includes("/bx-")) {
      return; // الصفحة الرئيسية لها هيدرها الخاص
    }
    const bar = document.createElement("div");
    bar.id = "bxs-global-nav";
    bar.innerHTML = renderBarInner();
    document.body.prepend(bar);
    bindBarEvents();
  }

  document.addEventListener("click", closeAll);
  document.documentElement.lang = lang;
  document.documentElement.dir = TEXT[lang].dir;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountGlobalBar);
  } else {
    mountGlobalBar();
  }

  window.BXS_I18N = { getLang: () => lang, setLang: applyGlobalLang };
})();
