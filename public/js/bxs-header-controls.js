(() => {
  const LANGS = [
    { code: "EN", dir: "ltr", htmlLang: "en" },
    { code: "AR", dir: "rtl", htmlLang: "ar" },
    { code: "FR", dir: "ltr", htmlLang: "fr" },
    { code: "ES", dir: "ltr", htmlLang: "es" },
    { code: "DE", dir: "ltr", htmlLang: "de" },
    { code: "ZH", dir: "ltr", htmlLang: "zh-CN" },
    { code: "RU", dir: "ltr", htmlLang: "ru" },
    { code: "JA", dir: "ltr", htmlLang: "ja" },
    { code: "HI", dir: "ltr", htmlLang: "hi" }
  ];

  const STORAGE_KEY = "bxs_lang";
  const localeCache = new Map();

  function getByCode(code) {
    return LANGS.find((l) => l.code === code) || LANGS[0];
  }

  async function loadLocale(htmlLang) {
    if (localeCache.has(htmlLang)) return localeCache.get(htmlLang);
    try {
      const res = await fetch(`/locales/${htmlLang}.json`, { cache: "no-store" });
      if (!res.ok) throw new Error("missing");
      const json = await res.json();
      localeCache.set(htmlLang, json);
      return json;
    } catch (_) {
      return null;
    }
  }

  function applyTranslations(dict) {
    if (!dict) return;
    if (dict.pageTitle) document.title = dict.pageTitle;

    const heroTitle = document.querySelector(".hero-title");
    if (heroTitle && dict.heroTitle) heroTitle.textContent = dict.heroTitle;

    document.querySelectorAll(".search-input").forEach((el) => {
      if (dict.search) el.setAttribute("placeholder", dict.search);
    });
    document.querySelectorAll(".search-btn").forEach((el) => {
      if (dict.searchBtn) el.textContent = dict.searchBtn;
    });

    const loginBtn = document.getElementById("bxsLoginBtn");
    if (loginBtn && dict.login) loginBtn.textContent = dict.login;

    const secTitle = document.querySelector(".secondary-card .card-title-sm");
    if (secTitle && dict.secTitle) secTitle.textContent = dict.secTitle;

    const adTitle = document.querySelector(".ad-card .card-title-sm");
    if (adTitle && dict.sponsored) adTitle.textContent = dict.sponsored;

    const adCopy = document.querySelector(".ad-copy");
    if (adCopy && dict.adCopy) adCopy.textContent = dict.adCopy;

    const adCta = document.querySelector(".ad-cta");
    if (adCta && dict.adCta) adCta.textContent = dict.adCta;

    const footer = document.querySelector(".footer .container");
    if (footer && dict.footer) footer.textContent = dict.footer;

    // KPI cards
    document.querySelectorAll(".primary-card").forEach((card) => {
      const key = card.dataset.kpiKey;
      const entry = key && dict.kpis && dict.kpis[key];
      if (!entry) return;
      const lbl = card.querySelector(".primary-label");
      const sub = card.querySelector(".primary-sub");
      if (lbl) lbl.textContent = entry[0];
      if (sub) sub.textContent = entry[1];
    });

    // List cards & rows
    document.querySelectorAll(".list-card").forEach((card) => {
      const key = card.dataset.listKey;
      const h2 = card.querySelector(".list-card-header h2");
      if (h2 && key && dict.lists && dict.lists[key]) h2.textContent = dict.lists[key];
    });

    document.querySelectorAll(".list-row").forEach((row) => {
      const key = row.dataset.serviceKey;
      const entry = key && dict.lists && dict.lists[key];
      if (!entry) return;
      const titleEl = row.querySelector(".row-primary");
      const subEl = row.querySelector(".row-secondary");
      const badgeEl = row.querySelector(".value-badge");
      if (titleEl) titleEl.textContent = entry[0];
      if (subEl) subEl.textContent = entry[1];
      if (badgeEl && badgeEl.tagName !== "A") badgeEl.textContent = dict.open || entry[2];
      if (badgeEl && badgeEl.tagName === "A") badgeEl.textContent = dict.open || "Open";
    });

    const footers = document.querySelectorAll(".list-card-footer");
    if (footers[0] && dict.viewAll) footers[0].textContent = `${dict.viewAll} ←`;
    if (footers[1] && dict.viewDetails) footers[1].textContent = `${dict.viewDetails} ←`;
  }

  async function applyLang(code) {
    const cfg = getByCode(code);
    document.documentElement.lang = cfg.htmlLang;
    document.documentElement.dir = cfg.dir;
    try { localStorage.setItem(STORAGE_KEY, cfg.code); } catch (_) {}

    document.querySelectorAll(".bxs-lang-item").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.code === cfg.code));
    });

    const dict = await loadLocale(cfg.htmlLang);
    applyTranslations(dict);
    window.BXS_I18N = { current: cfg.code, setLang: applyLang };
  }

  function ensureControls() {
    const header = document.querySelector("header .container, header .nav, header .navbar-inner, header");
    if (!header) return;

    const legacyToggle = document.querySelector("header .nav-toggle, header #navToggle");
    if (legacyToggle) legacyToggle.remove();

    if (!document.getElementById("bxsControls")) {
      const wrap = document.createElement("div");
      wrap.id = "bxsControls";
      wrap.className = "bxs-header-controls";

      const menuBtn = document.createElement("button");
      menuBtn.type = "button";
      menuBtn.className = "bxs-circle-btn";
      menuBtn.setAttribute("aria-label", "Navigation menu");
      menuBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="16" y2="12"/><line x1="4" y1="17" x2="12" y2="17"/></svg>`;

      const langBtn = document.createElement("button");
      langBtn.type = "button";
      langBtn.id = "bxsLangBtn";
      langBtn.className = "bxs-circle-btn";
      langBtn.setAttribute("aria-label", "Select language");
      langBtn.setAttribute("aria-expanded", "false");
      langBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="8" rx="2"/><path d="M5.5 9.5 7 6l1.5 3.5M5.8 8.4h2.4"/><circle cx="17" cy="17" r="4"/><path d="M15.6 18.4 17 15.3l1.4 3.1M16 17.5h2"/><path d="M14 7h4l-1.5 2.5"/></svg>`;

      const loginBtn = document.createElement("button");
      loginBtn.type = "button";
      loginBtn.id = "bxsLoginBtn";
      loginBtn.className = "bxs-pill-btn bxs-btn-login";
      loginBtn.textContent = "Login";

      wrap.append(menuBtn, langBtn, loginBtn);
      header.appendChild(wrap);

      const menu = document.createElement("div");
      menu.id = "bxsLangMenu";
      menu.className = "bxs-lang-menu";
      menu.setAttribute("role", "listbox");

      LANGS.forEach((l) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "bxs-lang-item";
        item.dataset.code = l.code;
        item.textContent = l.code;
        item.addEventListener("click", () => {
          applyLang(l.code);
          menu.classList.remove("open");
          langBtn.classList.remove("is-active");
          langBtn.setAttribute("aria-expanded", "false");
        });
        menu.appendChild(item);
      });
      document.body.appendChild(menu);

      const dialog = document.createElement("dialog");
      dialog.id = "bxsAuthDialog";
      dialog.className = "bxs-auth-dialog";
      dialog.innerHTML = `
        <form id="bxsAuthForm" method="dialog">
          <div class="bxs-auth-head">
            <h2 id="bxsAuthTitle">Login</h2>
            <button type="button" class="bxs-circle-btn" id="bxsAuthClose" aria-label="Close">×</button>
          </div>
          <div class="bxs-auth-field">
            <label for="bxsAuthEmail">Email</label>
            <input id="bxsAuthEmail" type="email" required placeholder="user@bxs.network" />
          </div>
          <div class="bxs-auth-field">
            <label for="bxsAuthPass">Password</label>
            <input id="bxsAuthPass" type="password" required placeholder="••••••••" />
          </div>
          <button type="submit" class="bxs-auth-submit" id="bxsAuthSubmit">Continue</button>
          <div class="bxs-auth-status" id="bxsAuthStatus"></div>
        </form>
      `;
      document.body.appendChild(dialog);

      menuBtn.addEventListener("click", () => {
        const navLinks = document.getElementById("navLinks") || document.querySelector(".nav-links");
        if (navLinks) navLinks.classList.toggle("open");
      });

      langBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = menu.classList.toggle("open");
        langBtn.classList.toggle("is-active", open);
        langBtn.setAttribute("aria-expanded", String(open));
      });

      document.addEventListener("click", (e) => {
        if (!menu.contains(e.target) && e.target !== langBtn && !langBtn.contains(e.target)) {
          menu.classList.remove("open");
          langBtn.classList.remove("is-active");
          langBtn.setAttribute("aria-expanded", "false");
        }
      });

      loginBtn.addEventListener("click", () => {
        document.getElementById("bxsAuthTitle").textContent = loginBtn.textContent || "Login";
        document.getElementById("bxsAuthStatus").textContent = "";
        dialog.showModal();
      });
      document.getElementById("bxsAuthClose").addEventListener("click", () => dialog.close());

      document.getElementById("bxsAuthForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const status = document.getElementById("bxsAuthStatus");
        const email = document.getElementById("bxsAuthEmail").value.trim();
        const password = document.getElementById("bxsAuthPass").value;
        try {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
          });
          if (!res.ok) throw new Error("auth_failed");
          status.textContent = "OK";
          setTimeout(() => dialog.close(), 600);
        } catch (_) {
          status.textContent = "Auth API endpoint pending (/api/auth/login)";
        }
      });
    }

    let saved = "EN";
    try { saved = localStorage.getItem(STORAGE_KEY) || "EN"; } catch (_) {}
    applyLang(saved);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureControls);
  } else {
    ensureControls();
  }
})();
