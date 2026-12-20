(() => {
  const LANGS = [
    { code: "EN", dir: "ltr", htmlLang: "en", search: "Search address / tx / block...", login: "Login", register: "Register", email: "Email", pass: "Password", submit: "Continue" },
    { code: "AR", dir: "rtl", htmlLang: "ar", search: "ابحث بالعنوان / المعاملة / الكتلة...", login: "تسجيل الدخول", register: "إنشاء حساب", email: "البريد الإلكتروني", pass: "كلمة المرور", submit: "متابعة" },
    { code: "FR", dir: "ltr", htmlLang: "fr", search: "Rechercher adresse / tx / bloc...", login: "Connexion", register: "Inscription", email: "E-mail", pass: "Mot de passe", submit: "Continuer" },
    { code: "ES", dir: "ltr", htmlLang: "es", search: "Buscar dirección / tx / bloque...", login: "Iniciar sesión", register: "Registrarse", email: "Correo", pass: "Contraseña", submit: "Continuar" },
    { code: "DE", dir: "ltr", htmlLang: "de", search: "Adresse / Tx / Block suchen...", login: "Login", register: "Registrieren", email: "E-Mail", pass: "Passwort", submit: "Weiter" },
    { code: "ZH", dir: "ltr", htmlLang: "zh-CN", search: "搜索地址 / 交易 / 区块...", login: "登录", register: "注册", email: "邮箱", pass: "密码", submit: "继续" },
    { code: "RU", dir: "ltr", htmlLang: "ru", search: "Поиск адреса / tx / блока...", login: "Войти", register: "Регистрация", email: "Эл. почта", pass: "Пароль", submit: "Продолжить" },
    { code: "JA", dir: "ltr", htmlLang: "ja", search: "アドレス / TX / ブロックを検索...", login: "ログイン", register: "登録", email: "メール", pass: "パスワード", submit: "続行" },
    { code: "HI", dir: "ltr", htmlLang: "hi", search: "पता / लेनदेन / ब्लॉक खोजें...", login: "लॉगिन", register: "पंजीकरण", email: "ईमेल", pass: "पासवर्ड", submit: "जारी रखें" }
  ];

  const STORAGE_KEY = "bxs_lang";
  const originals = new WeakMap();
  const localeCache = new Map();

  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "SVG"]);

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

  function translateTextNodes(dict) {
    const labels = (dict && dict.labels) || {};
    const navMap = (dict && dict.nav) || {};
    const reverseNav = {};
    for (const [key, val] of Object.entries(navMap)) {
      reverseNav[key.toLowerCase()] = val;
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const pending = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName) || parent.closest("#bxsLangMenu, #bxsAuthDialog")) continue;
      const raw = node.nodeValue;
      if (!raw || !raw.trim()) continue;
      if (!originals.has(node)) originals.set(node, raw);
      const base = originals.get(node);
      const trimmed = base.trim();

      if (labels[trimmed]) {
        node.nodeValue = base.replace(trimmed, labels[trimmed]);
      } else if (parent.closest(".nav-links")) {
        const href = (parent.getAttribute("href") || "").toLowerCase();
        const match = Object.keys(reverseNav).find((k) => href.includes(k));
        if (match) node.nodeValue = base.replace(trimmed, reverseNav[match]);
      } else if (dict && dict._runtimeMap && dict._runtimeMap[trimmed]) {
        node.nodeValue = base.replace(trimmed, dict._runtimeMap[trimmed]);
      } else {
        pending.push({ node, base, trimmed });
      }
    }
    return pending;
  }

  async function tryRemoteTranslate(pending, targetLang) {
    if (!pending.length || targetLang === "en") return;
    const unique = [...new Set(pending.map((p) => p.trimmed))].slice(0, 40);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: targetLang, texts: unique })
      });
      if (!res.ok) return;
      const data = await res.json();
      const map = data && data.translations;
      if (!map || typeof map !== "object") return;
      const dict = localeCache.get(targetLang) || {};
      dict._runtimeMap = Object.assign({}, dict._runtimeMap || {}, map);
      localeCache.set(targetLang, dict);
      for (const item of pending) {
        if (map[item.trimmed]) {
          item.node.nodeValue = item.base.replace(item.trimmed, map[item.trimmed]);
        }
      }
    } catch (_) {}
  }

  async function applyLang(code) {
    const cfg = getByCode(code);
    document.documentElement.lang = cfg.htmlLang;
    document.documentElement.dir = cfg.dir;
    try { localStorage.setItem(STORAGE_KEY, cfg.code); } catch (_) {}

    const dict = await loadLocale(cfg.htmlLang);
    const searchPlaceholder = (dict && dict.search) || cfg.search;

    document.querySelectorAll(".search-input").forEach((el) => {
      el.setAttribute("placeholder", searchPlaceholder);
    });

    const loginBtn = document.getElementById("bxsLoginBtn");
    const regBtn = document.getElementById("bxsRegisterBtn");
    if (loginBtn) loginBtn.textContent = (dict && dict.login) || cfg.login;
    if (regBtn) regBtn.textContent = (dict && dict.register) || cfg.register;

    const emailLbl = document.querySelector('label[for="bxsAuthEmail"]');
    const passLbl = document.querySelector('label[for="bxsAuthPass"]');
    const submitBtn = document.getElementById("bxsAuthSubmit");
    if (emailLbl) emailLbl.textContent = cfg.email;
    if (passLbl) passLbl.textContent = cfg.pass;
    if (submitBtn) submitBtn.textContent = cfg.submit;

    document.querySelectorAll(".bxs-lang-item").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.code === cfg.code));
    });

    const pending = translateTextNodes(dict);
    await tryRemoteTranslate(pending, cfg.htmlLang);

    window.BXS_I18N = { current: cfg.code, setLang: applyLang };
  }

  function ensureControls() {
    const header = document.querySelector("header .container, header .nav, header .navbar-inner, header");
    if (!header || document.getElementById("bxsControls")) return;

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

    const regBtn = document.createElement("button");
    regBtn.type = "button";
    regBtn.id = "bxsRegisterBtn";
    regBtn.className = "bxs-pill-btn bxs-btn-register";
    regBtn.textContent = "Register";

    wrap.append(menuBtn, langBtn, loginBtn, regBtn);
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

    const openAuth = (mode) => {
      document.getElementById("bxsAuthTitle").textContent = mode === "register" ? "Register" : "Login";
      document.getElementById("bxsAuthStatus").textContent = "";
      dialog.showModal();
    };
    loginBtn.addEventListener("click", () => openAuth("login"));
    regBtn.addEventListener("click", () => openAuth("register"));
    document.getElementById("bxsAuthClose").addEventListener("click", () => dialog.close());

    document.getElementById("bxsAuthForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = document.getElementById("bxsAuthStatus");
      const mode = document.getElementById("bxsAuthTitle").textContent.toLowerCase();
      const email = document.getElementById("bxsAuthEmail").value.trim();
      const password = document.getElementById("bxsAuthPass").value;
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        if (!res.ok) throw new Error("auth_failed");
        status.textContent = "OK";
        setTimeout(() => dialog.close(), 600);
      } catch (_) {
        status.textContent = "Auth API endpoint pending (" + endpoint + ")";
      }
    });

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
