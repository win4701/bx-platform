(() => {
  const LANGS = [
    { code: "EN", dir: "ltr", htmlLang: "en", search: "Search address / tx / block...", login: "Login", register: "Register", signIn: "Sign in", email: "Email", pass: "Password" },
    { code: "AR", dir: "rtl", htmlLang: "ar", search: "ابحث بالعنوان / المعاملة / الكتلة...", login: "تسجيل الدخول", register: "إنشاء حساب", signIn: "دخول", email: "البريد الإلكتروني", pass: "كلمة المرور" },
    { code: "FR", dir: "ltr", htmlLang: "fr", search: "Rechercher adresse / tx / bloc...", login: "Connexion", register: "Inscription", signIn: "Se connecter", email: "E-mail", pass: "Mot de passe" },
    { code: "ES", dir: "ltr", htmlLang: "es", search: "Buscar dirección / tx / bloque...", login: "Iniciar sesión", register: "Registrarse", signIn: "Entrar", email: "Correo", pass: "Contraseña" },
    { code: "DE", dir: "ltr", htmlLang: "de", search: "Adresse / Tx / Block suchen...", login: "Login", register: "Registrieren", signIn: "Anmelden", email: "E-Mail", pass: "Passwort" },
    { code: "ZH", dir: "ltr", htmlLang: "zh-CN", search: "搜索地址 / 交易 / 区块...", login: "登录", register: "注册", signIn: "立即登录", email: "邮箱", pass: "密码" },
    { code: "RU", dir: "ltr", htmlLang: "ru", search: "Поиск адреса / tx / блока...", login: "Войти", register: "Регистрация", signIn: "Войти", email: "Эл. почта", pass: "Пароль" },
    { code: "JA", dir: "ltr", htmlLang: "ja", search: "アドレス / TX / ブロックを検索...", login: "ログイン", register: "登録", signIn: "サインイン", email: "メール", pass: "パスワード" },
    { code: "HI", dir: "ltr", htmlLang: "hi", search: "पता / लेनदेन / ब्लॉक खोजें...", login: "लॉगिन", register: "पंजीकरण", signIn: "साइन इन करें", email: "ईमेल", pass: "पासवर्ड" }
  ];

  const STORAGE_KEY = "bxs_lang";

  function applyLang(code) {
    const cfg = LANGS.find((l) => l.code === code) || LANGS[0];
    document.documentElement.lang = cfg.htmlLang;
    document.documentElement.dir = cfg.dir;
    try { localStorage.setItem(STORAGE_KEY, cfg.code); } catch (_) {}

    document.querySelectorAll(".search-input").forEach((el) => {
      el.setAttribute("placeholder", cfg.search);
    });
    const loginBtn = document.getElementById("bxsLoginBtn");
    const regBtn = document.getElementById("bxsRegisterBtn");
    if (loginBtn) loginBtn.textContent = cfg.login;
    if (regBtn) regBtn.textContent = cfg.register;

    document.querySelectorAll(".bxs-lang-item").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.code === cfg.code));
    });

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
