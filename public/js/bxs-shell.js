(() => {
  if (window.__BXS_SHELL_V4__) return;
  window.__BXS_SHELL_V4__ = true;

  const V = Date.now().toString(36);
  const STORAGE_KEY = "bxs_lang_v1";

  const LANGS = [
    { code: "ar", label: "العربية", rtl: true,  menu: "قائمة BxScan", home: "الرئيسية", block: "نظرة الكتل", wallet: "نقل المحفظة", charts: "الرسوم", login: "دخول" },
    { code: "en", label: "English",  rtl: false, menu: "BxScan Menu",  home: "Home",       block: "Block Overview", wallet: "Wallet Transfer", charts: "Charts", login: "Login" },
    { code: "fr", label: "Français", rtl: false, menu: "Menu BxScan",  home: "Accueil",    block: "Aperçu Blocs", wallet: "Transfert Wallet", charts: "Graphiques", login: "Connexion" },
    { code: "es", label: "Español",  rtl: false, menu: "Menú BxScan",  home: "Inicio",     block: "Vista Bloques", wallet: "Transferir Wallet", charts: "Gráficos", login: "Entrar" },
    { code: "de", label: "Deutsch",  rtl: false, menu: "BxScan Menü",  home: "Start",      block: "Block-Übersicht", wallet: "Wallet-Transfer", charts: "Charts", login: "Login" },
    { code: "tr", label: "Türkçe",   rtl: false, menu: "BxScan Menü",  home: "Ana Sayfa",  block: "Blok Özeti", wallet: "Cüzdan Transferi", charts: "Grafikler", login: "Giriş" },
    { code: "zh", label: "中文",     rtl: false, menu: "BxScan 菜单",  home: "首页",       block: "区块概览", wallet: "钱包转账", charts: "图表", login: "登录" },
    { code: "ja", label: "日本語",   rtl: false, menu: "BxScan メニュー", home: "ホーム",  block: "ブロック概要", wallet: "ウォレット送金", charts: "チャート", login: "ログイン" },
    { code: "ko", label: "한국어",   rtl: false, menu: "BxScan 메뉴",  home: "홈",         block: "블록 개요", wallet: "지갑 전송", charts: "차트", login: "로그인" },
    { code: "ru", label: "Русский",  rtl: false, menu: "Меню BxScan",  home: "Главная",    block: "Обзор блоков", wallet: "Перевод кошелька", charts: "Графики", login: "Войти" }
  ];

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

    const labels = [lang.home, lang.block, lang.wallet, lang.charts, lang.login];
    drawer.querySelectorAll(".bxs-drawer__link").forEach((a, i) => {
      if (labels[i]) a.textContent = labels[i];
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

    // أيقونة + text.png فقط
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

    // أزرار التحكم اليمنى: Menu دائري + Translate دائري + Login
    let actions = bar.querySelector(".bxs-header-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "bxs-header-actions";
      bar.append(actions);
    }
    document.querySelectorAll(".bxs-menu-btn").forEach((b) => b.remove());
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
      <nav class="bxs-drawer__nav">
        <a class="bxs-drawer__link" href="/index.html">Home</a>
        <a class="bxs-drawer__link" href="/bx-explorer/block.html?view=overview">Block Overview</a>
        <a class="bxs-drawer__link" href="/bx-wallet/wallet.html?view=transfer">Wallet Transfer</a>
        <a class="bxs-drawer__link" href="/bx-charts/charts.html">Charts</a>
        <a class="bxs-drawer__link" href="/auth.html">Login</a>
      </nav>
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
    document.addEventListener("click", () => langMenu.classList.remove("is-open"), { once: false });
    drawer.querySelector(".bxs-drawer__close").onclick = () => toggleDrawer(false);
    backdrop.onclick = () => toggleDrawer(false);

    applyLang(getLang(), drawer, actions);
  }

  function syncSingleBanner() {
    const header = document.querySelector("header, .bxs-header");
    const banners = [
      ...document.querySelectorAll(
        ".bxs-unified-banner, .bxs-banner-full, .bxs-pinned-banner, .bxs-banner-fix"
      )
    ];
    document.querySelectorAll(".bxs-service-photo-banner").forEach((el) => el.remove());
    if (!banners.length) return;
    const primary = banners[0];
    banners.slice(1).forEach((el) => el.remove());
    if (header && primary.previousElementSibling !== header) {
      header.insertAdjacentElement("afterend", primary);
    }
  }

  function boot() {
    ensureHeaderAndControls();
    syncSingleBanner();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
