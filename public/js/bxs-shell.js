(() => {
  if (window.__BXS_SHELL_V5__) return;
  window.__BXS_SHELL_V5__ = true;

  const V = Date.now().toString(36);
  const STORAGE_KEY = "bxs_lang_v1";

  const SERVICES = [
    { href: "/index.html", key: "home", fallback: "Home" },
    { href: "/bx-explorer/explorer.html", key: "explorer", fallback: "Explorer" },
    { href: "/bx-explorer/block.html?view=overview", key: "block", fallback: "Block Overview" },
    { href: "/bx-validator/delegator.html", key: "delegator", fallback: "Top Delegators" },
    { href: "/bx-validator/validator.html", key: "validator", fallback: "Validators" },
    { href: "/bx-wallet/wallet.html?view=transfer", key: "wallet", fallback: "Wallet Transfer" },
    { href: "/bx-bridge/bridge.html", key: "bridge", fallback: "Bridge" },
    { href: "/bx-chain/chain.html", key: "chain", fallback: "Chain" },
    { href: "/bx-charts/charts.html", key: "charts", fallback: "Charts" },
    { href: "/bx-governance/governance.html", key: "governance", fallback: "Governance" },
    { href: "/bx-identity/identity.html", key: "identity", fallback: "Identity" },
    { href: "/bx-launchpad/launchpad.html", key: "launchpad", fallback: "Launchpad" },
    { href: "/bx-docs/docs.html", key: "docs", fallback: "Docs" },
    { href: "/auth.html", key: "login", fallback: "Login" }
  ];

  const LANGS = [
    { code: "ar", label: "العربية", rtl: true,  menu: "قائمة BxScan", search: "ابحث عن خدمة...", login: "دخول" },
    { code: "en", label: "English",  rtl: false, menu: "BxScan Menu",  search: "Search services...", login: "Login" },
    { code: "fr", label: "Français", rtl: false, menu: "Menu BxScan",  search: "Rechercher un service...", login: "Connexion" },
    { code: "es", label: "Español",  rtl: false, menu: "Menú BxScan",  search: "Buscar servicio...", login: "Entrar" },
    { code: "de", label: "Deutsch",  rtl: false, menu: "BxScan Menü",  search: "Dienst suchen...", login: "Login" },
    { code: "tr", label: "Türkçe",   rtl: false, menu: "BxScan Menü",  search: "Servis ara...", login: "Giriş" },
    { code: "zh", label: "中文",     rtl: false, menu: "BxScan 菜单",  search: "搜索服务...", login: "登录" },
    { code: "ja", label: "日本語",   rtl: false, menu: "BxScan メニュー", search: "サービスを検索...", login: "ログイン" },
    { code: "ko", label: "한국어",   rtl: false, menu: "BxScan 메뉴",  search: "서비스 검색...", login: "로그인" },
    { code: "ru", label: "Русский",  rtl: false, menu: "Меню BxScan",  search: "Поиск сервиса...", login: "Войти" }
  ];

  const SERVICE_LABELS = {
    ar: { home: "الرئيسية", explorer: "المستكشف", block: "نظرة الكتل", delegator: "كبار المفوضين", validator: "المدققون", wallet: "نقل المحفظة", bridge: "الجسر", chain: "السلسلة", charts: "الرسوم", governance: "الحوكمة", identity: "الهوية", launchpad: "الإطلاق", docs: "التوثيق", login: "دخول" },
    en: { home: "Home", explorer: "Explorer", block: "Block Overview", delegator: "Top Delegators", validator: "Validators", wallet: "Wallet Transfer", bridge: "Bridge", chain: "Chain", charts: "Charts", governance: "Governance", identity: "Identity", launchpad: "Launchpad", docs: "Docs", login: "Login" },
    fr: { home: "Accueil", explorer: "Explorateur", block: "Aperçu Blocs", delegator: "Délégués", validator: "Validateurs", wallet: "Transfert Wallet", bridge: "Pont", chain: "Chaîne", charts: "Graphiques", governance: "Gouvernance", identity: "Identité", launchpad: "Launchpad", docs: "Docs", login: "Connexion" },
    es: { home: "Inicio", explorer: "Explorador", block: "Vista Bloques", delegator: "Delegadores", validator: "Validadores", wallet: "Transferir Wallet", bridge: "Puente", chain: "Cadena", charts: "Gráficos", governance: "Gobernanza", identity: "Identidad", launchpad: "Launchpad", docs: "Docs", login: "Entrar" },
    de: { home: "Start", explorer: "Explorer", block: "Block-Übersicht", delegator: "Delegatoren", validator: "Validatoren", wallet: "Wallet-Transfer", bridge: "Bridge", chain: "Chain", charts: "Charts", governance: "Governance", identity: "Identität", launchpad: "Launchpad", docs: "Docs", login: "Login" },
    tr: { home: "Ana Sayfa", explorer: "Gezgin", block: "Blok Özeti", delegator: "Delege Edenler", validator: "Doğrulayıcılar", wallet: "Cüzdan Transferi", bridge: "Köprü", chain: "Zincir", charts: "Grafikler", governance: "Yönetişim", identity: "Kimlik", launchpad: "Launchpad", docs: "Belgeler", login: "Giriş" },
    zh: { home: "首页", explorer: "浏览器", block: "区块概览", delegator: "委托人", validator: "验证节点", wallet: "钱包转账", bridge: "跨链桥", chain: "主链", charts: "图表", governance: "治理", identity: "身份", launchpad: "发射台", docs: "文档", login: "登录" },
    ja: { home: "ホーム", explorer: "エクスプローラー", block: "ブロック概要", delegator: "委任者", validator: "バリデーター", wallet: "ウォレット送金", bridge: "ブリッジ", chain: "チェーン", charts: "チャート", governance: "ガバナンス", identity: "ID", launchpad: "ローンチパッド", docs: "ドキュメント", login: "ログイン" },
    ko: { home: "홈", explorer: "탐색기", block: "블록 개요", delegator: "위임자", validator: "검증인", wallet: "지갑 전송", bridge: "브리지", chain: "체인", charts: "차트", governance: "거버넌스", identity: "신원", launchpad: "런치패드", docs: "문서", login: "로그인" },
    ru: { home: "Главная", explorer: "Обозреватель", block: "Обзор блоков", delegator: "Делегаторы", validator: "Валидаторы", wallet: "Перевод кошелька", bridge: "Мост", chain: "Сеть", charts: "Графики", governance: "Управление", identity: "ID", launchpad: "Лаунчпад", docs: "Доки", login: "Войти" }
  };

  function getLang() {
    const saved = (localStorage.getItem(STORAGE_KEY) || document.documentElement.lang || "ar").toLowerCase();
    return LANGS.find((l) => l.code === saved) || LANGS[0];
  }

  function applyLang(lang, drawer, actions) {
    localStorage.setItem(STORAGE_KEY, lang.code);
    document.documentElement.lang = lang.code;
    document.documentElement.dir = lang.rtl ? "rtl" : "ltr";

    const langBtn = actions.querySelector(".bxs-lang-btn");
    if (langBtn) langBtn.setAttribute("title", `Translate (${lang.label})`);

    actions.querySelectorAll(".bxs-lang-item").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.code === lang.code);
    });

    const loginBtn = actions.querySelector(".bxs-login-btn");
    if (loginBtn) loginBtn.textContent = lang.login;

    const headTitle = drawer.querySelector(".bxs-drawer__head span");
    if (headTitle) headTitle.textContent = lang.menu;

    const searchInput = drawer.querySelector(".bxs-drawer__search");
    if (searchInput) searchInput.placeholder = lang.search;

    const dict = SERVICE_LABELS[lang.code] || SERVICE_LABELS.en;
    const curPath = location.pathname.replace(/\/index\.html$/, "/");
    drawer.querySelectorAll(".bxs-drawer__link").forEach((a) => {
      const k = a.dataset.key;
      if (k && dict[k]) a.textContent = dict[k];
      const targetPath = new URL(a.href, location.origin).pathname.replace(/\/index\.html$/, "/");
      a.classList.toggle("is-active", targetPath === curPath);
    });
  }

  function ensureHeaderAndControls() {
    let header = document.querySelector("header, .bxs-header");
    if (!header) {
      header = document.createElement("header");
      header.className = "bxs-header";
      document.body.prepend(header);
    }
    header.classList.add("bxs-header", "bxs-header--bloxio-fit");

    let bar = header.querySelector(".bxs-header__bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "bxs-header__bar";
      header.prepend(bar);
    }

    let brand = bar.querySelector(".bxs-brand");
    if (!brand) {
      brand = document.createElement("a");
      brand.href = "/index.html";
      brand.className = "bxs-brand bxs-brand--side";
      bar.prepend(brand);
    }
    brand.href = "/index.html";

    const existingImgs = [...brand.querySelectorAll("img")];
    const mark = existingImgs[0] || document.createElement("img");
    mark.src = "/assets/icons/logo.png";
    mark.alt = "BxScan";
    mark.className = "bxs-logo-mark";

    const textImg = document.createElement("img");
    textImg.src = "/assets/icons/text.png?v=" + V;
    textImg.alt = "BxScan";
    textImg.className = "bxs-text-logo bxs-text-logo-img";
    textImg.onerror = () => textImg.remove();
    brand.replaceChildren(mark, textImg);

    document.querySelectorAll(".bxs-menu-btn").forEach((b) => b.remove());
    let actions = bar.querySelector(".bxs-header-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "bxs-header-actions";
      bar.append(actions);
    }
    actions.innerHTML = "";

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "bxs-menu-btn";
    menuBtn.setAttribute("aria-label", "Menu");
    menuBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`;

    const langBtn = document.createElement("button");
    langBtn.type = "button";
    langBtn.className = "bxs-lang-btn";
    langBtn.setAttribute("aria-label", "Translate");
    langBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>`;

    const langMenu = document.createElement("div");
    langMenu.className = "bxs-lang-menu";
    for (const l of LANGS) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "bxs-lang-item";
      item.dataset.code = l.code;
      item.innerHTML = `<span>${l.label}</span><small>${l.code.toUpperCase()}</small>`;
      item.addEventListener("click", () => {
        applyLang(l, drawer, actions);
        langMenu.classList.remove("is-open");
      });
      langMenu.append(item);
    }

    const loginLink = document.createElement("a");
    loginLink.href = "/auth.html";
    loginLink.className = "bxs-login-btn";
    loginLink.textContent = "Login";

    actions.append(menuBtn, langBtn, langMenu, loginLink);

    let backdrop = document.querySelector(".bxs-drawer-backdrop");
    let drawer = document.querySelector(".bxs-drawer");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.className = "bxs-drawer-backdrop";
      document.body.append(backdrop);
    }
    if (!drawer) {
      drawer = document.createElement("aside");
      drawer.className = "bxs-drawer";
      document.body.append(drawer);
    }
    drawer.innerHTML = `
      <div class="bxs-drawer__head">
        <span>BxScan Menu</span>
        <button type="button" class="bxs-drawer__close" aria-label="Close">✕</button>
      </div>
      <div class="bxs-drawer__search-wrap">
        <input type="search" class="bxs-drawer__search" placeholder="Search services..." autocomplete="off" />
      </div>
      <nav class="bxs-drawer__nav">
        ${SERVICES.map((s) => `<a class="bxs-drawer__link" data-key="${s.key}" href="${s.href}">${s.fallback}</a>`).join("\n        ")}
      </nav>
      <div class="bxs-drawer__empty">No matching service</div>
    `;

    const toggleDrawer = (open) => {
      drawer.classList.toggle("is-open", open);
      backdrop.classList.toggle("is-open", open);
    };
    menuBtn.onclick = () => {
      langMenu.classList.remove("is-open");
      toggleDrawer(true);
    };
    langBtn.onclick = (e) => {
      e.stopPropagation();
      langMenu.classList.toggle("is-open");
    };
    document.addEventListener("click", () => langMenu.classList.remove("is-open"));
    drawer.querySelector(".bxs-drawer__close").onclick = () => toggleDrawer(false);
    backdrop.onclick = () => toggleDrawer(false);

    const searchInput = drawer.querySelector(".bxs-drawer__search");
    const emptyEl = drawer.querySelector(".bxs-drawer__empty");
    searchInput.oninput = () => {
      const q = searchInput.value.trim().toLowerCase();
      let visible = 0;
      drawer.querySelectorAll(".bxs-drawer__link").forEach((a) => {
        const hay = [a.textContent, a.dataset.key, a.getAttribute("href")].join(" ").toLowerCase();
        const match = !q || hay.includes(q);
        a.style.display = match ? "" : "none";
        if (match) visible++;
      });
      emptyEl.classList.toggle("is-visible", visible === 0);
    };
    drawer.querySelectorAll(".bxs-drawer__link").forEach((a) => {
      a.addEventListener("click", () => toggleDrawer(false));
    });

    applyLang(getLang(), drawer, actions);
  }

  function cleanTopCards() {
    document.getElementById("bxs-hero-banner")?.remove();
    document.querySelectorAll(".bxs-hero-banner, .bxs-unified-banner__live, .bxs-pinned-banner__live, .bxs-banner-fix__live").forEach((el) => el.remove());

    // إزالة كارت BX Portal (SVG Active) المكرر أسفل شريط BxScan Portal
    [...document.querySelectorAll("div, section, article")].forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer, main > section, [data-modules]")) return;
      const t = (el.textContent || "").trim();
      if (t.includes("BXS NETWORK SERVICE") && t.includes("SVG Active") && t.length < 140) {
        el.remove();
      }
    });
  }

  function boot() {
    window.__BXS_SHELL_BOOT__ = boot;
    ensureHeaderAndControls();
    cleanTopCards();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(cleanTopCards, 500);
})();
