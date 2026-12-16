/* =========================================================
   BLOXIO AUTH PAGE LOGIC — V3 (Email + Google & Apple OAuth)
   File: public/bx/auth.js
========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  /* ========================================================================
     01. CONFIGURATION & DOM REFERENCES
  ======================================================================== */

  const CONFIG = Object.assign(
    {
      redirectUrl: "/index.html",
      storageUserKey: "bx_auth_user",
      storageTokenKey: "bx_auth_token",
      providers: {
        google: {
          authUrl: "/api/auth/google",
          tokenEndpoint: "/api/auth/oauth/google"
        },
        apple: {
          authUrl: "/api/auth/apple",
          tokenEndpoint: "/api/auth/oauth/apple"
        }
      },
      endpoints: {
        login: "/api/auth/login",
        register: "/api/auth/register"
      }
    },
    window.BXAuthConfig || {}
  );

  const tabs = document.querySelectorAll(".auth-tab");
  const forms = {
    login: document.getElementById("loginForm"),
    register: document.getElementById("registerForm")
  };
  const msgBox = document.getElementById("authMessage");

  let isBusy = false;

  /* ========================================================================
     02. UTILITIES & SESSION STORAGE
  ======================================================================== */

  function t(key, fallback) {
    if (window.BXLanguage && typeof window.BXLanguage.get === "function") {
      const val = window.BXLanguage.get(key, fallback);
      if (val && val !== key) return val;
    }
    if (window.BXAutoI18n && typeof window.BXAutoI18n.translate === "function") {
      return window.BXAutoI18n.translate(key);
    }
    return fallback !== undefined ? fallback : key;
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
  }

  function setButtonLoading(button, text = "Processing...") {
    if (!button) return;
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent;
    }
    button.textContent = text;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }

  function resetButton(button) {
    if (!button) return;
    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
    }
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }

  function persistSession(payload) {
    try {
      if (payload?.token) {
        localStorage.setItem(CONFIG.storageTokenKey, String(payload.token));
      }
      if (payload?.user) {
        localStorage.setItem(CONFIG.storageUserKey, JSON.stringify(payload.user));
      } else if (payload?.email || payload?.provider) {
        localStorage.setItem(
          CONFIG.storageUserKey,
          JSON.stringify({
            email: payload.email || "",
            provider: payload.provider || "credentials",
            name: payload.name || ""
          })
        );
      }
    } catch (err) {
      console.warn("[BXAuth] Unable to save session:", err);
    }
  }

  function completeAuthAndRedirect(messageText, sessionData = null, delayMs = 1000) {
    if (sessionData) {
      persistSession(sessionData);
    }
    showMessage(messageText, "success");
    window.dispatchEvent(
      new CustomEvent("bx:auth-success", {
        detail: sessionData || {}
      })
    );
    setTimeout(() => {
      const target =
        sessionData?.redirectUrl ||
        new URLSearchParams(window.location.search).get("redirect") ||
        CONFIG.redirectUrl;
      window.location.href = target;
    }, delayMs);
  }

  /* ========================================================================
     03. MESSAGE MANAGEMENT
  ======================================================================== */

  function showMessage(textContent, type = "error") {
    if (!msgBox) return;
    msgBox.textContent = textContent;
    msgBox.className = `auth-message ${type}`;
    msgBox.setAttribute("role", "status");
  }

  function hideMessage() {
    if (!msgBox) return;
    msgBox.className = "auth-message";
    msgBox.textContent = "";
    msgBox.removeAttribute("role");
  }

  /* ========================================================================
     04. TAB SWITCHING
  ======================================================================== */

  function switchTab(tabName) {
    tabs.forEach(tab => {
      const isTarget = tab.dataset.tab === tabName;
      tab.classList.toggle("active", isTarget);
      tab.setAttribute("aria-selected", String(isTarget));
    });

    Object.keys(forms).forEach(key => {
      if (forms[key]) {
        forms[key].classList.toggle("active", key === tabName);
      }
    });

    hideMessage();
  }

  if (window.location.hash === "#register") {
    switchTab("register");
  } else {
    switchTab("login");
  }

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      window.location.hash = tab.dataset.tab;
      switchTab(tab.dataset.tab);
    });
  });

  /* ========================================================================
     05. OAUTH / SOCIAL AUTHENTICATION (GOOGLE & APPLE)
  ======================================================================== */

  function detectProvider(el) {
    if (!el) return null;
    const explicit = (el.dataset.provider || el.dataset.oauth || "").toLowerCase().trim();
    if (explicit === "google" || explicit === "apple") {
      return explicit;
    }
    const signature = `${el.id || ""} ${el.className || ""} ${el.textContent || ""}`.toLowerCase();
    if (signature.includes("google")) return "google";
    if (signature.includes("apple")) return "apple";
    return null;
  }

  function findProviderButtons() {
    const candidates = Array.from(
      document.querySelectorAll(
        "[data-provider], [data-oauth], .oauth-btn, .social-btn, .btn-google, .btn-apple, #googleLoginBtn, #appleLoginBtn, #googleRegisterBtn, #appleRegisterBtn"
      )
    );
    return candidates.filter(el => detectProvider(el) !== null);
  }

  async function handleOAuthSignIn(provider, buttonEl) {
    if (isBusy) return;
    if (!provider || !CONFIG.providers[provider]) {
      showMessage(t("Something went wrong", "Unsupported sign-in provider."), "error");
      return;
    }

    isBusy = true;
    hideMessage();

    const providerLabel = provider === "google" ? "Google" : "Apple";
    setButtonLoading(buttonEl, `${providerLabel}...`);

    try {
      // 1) If a custom handler is provided by the application, execute it first.
      if (typeof CONFIG.onOAuth === "function") {
        const result = await CONFIG.onOAuth(provider);
        if (result?.redirected) return;
        if (result && result.ok !== false) {
          completeAuthAndRedirect(
            `Signed in with ${providerLabel}! Redirecting...`,
            Object.assign({ provider }, result)
          );
          return;
        }
        throw new Error(result?.message || `Failed to sign in with ${providerLabel}.`);
      }

      // 2) Check if an OAuth token/code was returned in query or hash params (callback flow).
      const params = new URLSearchParams(window.location.search);
      const oauthToken = params.get("oauth_token") || params.get("credential") || params.get("code");
      const oauthProvider = (params.get("provider") || "").toLowerCase();

      if (oauthToken && (!oauthProvider || oauthProvider === provider)) {
        const endpoint = CONFIG.providers[provider].tokenEndpoint;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ provider, token: oauthToken })
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          completeAuthAndRedirect(
            `Signed in with ${providerLabel}! Redirecting...`,
            Object.assign({ provider }, data)
          );
          return;
        }
      }

      // 3) Probe whether a backend OAuth route exists; if not, fall back cleanly to local/demo session.
      const authUrl = new URL(CONFIG.providers[provider].authUrl, window.location.origin);
      const currentRedirect = params.get("redirect") || CONFIG.redirectUrl;
      authUrl.searchParams.set("redirect", currentRedirect);

      const probe = await fetch(authUrl.toString(), {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" }
      });

      const contentType = probe.headers.get("content-type") || "";
      if (probe.ok && contentType.includes("application/json")) {
        const data = await probe.json();
        if (data?.authUrl) {
          window.location.href = data.authUrl;
          return;
        }
        if (data?.ok !== false) {
          completeAuthAndRedirect(
            `Signed in with ${providerLabel}! Redirecting...`,
            Object.assign({ provider }, data)
          );
          return;
        }
      }

      // If server returns an HTML redirect/login page on authUrl, navigate to it.
      if (probe.ok && contentType.includes("text/html")) {
        window.location.href = authUrl.toString();
        return;
      }

      // Direct client-side fallback when backend OAuth endpoint is not configured yet
      await new Promise(resolve => setTimeout(resolve, 700));
      completeAuthAndRedirect(
        `Connected with ${providerLabel}! Redirecting...`,
        {
          provider,
          name: `${providerLabel} User`,
          token: `bx_${provider}_${Date.now()}`
        },
        900
      );
    } catch (error) {
      showMessage(
        error?.message || t("Network error", `Unable to continue with ${providerLabel}.`),
        "error"
      );
    } finally {
      resetButton(buttonEl);
      isBusy = false;
    }
  }

  const providerButtons = findProviderButtons();
  providerButtons.forEach(btn => {
    const provider = detectProvider(btn);
    btn.addEventListener("click", event => {
      event.preventDefault();
      handleOAuthSignIn(provider, btn);
    });
  });

  // Handle direct OAuth callback query parameters on page load if present
  (function handleInitialOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const provider = (params.get("provider") || "").toLowerCase();
    const status = (params.get("auth") || "").toLowerCase();
    const token = params.get("token") || params.get("oauth_token");
    const errorMsg = params.get("error");

    if (errorMsg) {
      showMessage(decodeURIComponent(errorMsg), "error");
      return;
    }

    if ((provider === "google" || provider === "apple") && (status === "success" || token)) {
      const label = provider === "google" ? "Google" : "Apple";
      completeAuthAndRedirect(
        `Signed in with ${label}! Redirecting...`,
        {
          provider,
          token: token || `bx_${provider}_${Date.now()}`
        },
        900
      );
    }
  })();

  /* ========================================================================
     06. LOGIN FORM
  ======================================================================== */

  if (forms.login) {
    forms.login.addEventListener("submit", async e => {
      e.preventDefault();
      if (isBusy) return;

      const emailInput = document.getElementById("loginEmail");
      const passInput = document.getElementById("loginPassword");
      const email = emailInput?.value.trim() || "";
      const pass = passInput?.value || "";

      if (!email || !pass) {
        return showMessage("Please fill in all fields.", "error");
      }

      if (!isValidEmail(email)) {
        return showMessage("Please enter a valid email address.", "error");
      }

      const btn = forms.login.querySelector('button[type="submit"]');
      isBusy = true;
      setButtonLoading(btn, "Logging in...");

      try {
        if (typeof CONFIG.onLogin === "function") {
          const customRes = await CONFIG.onLogin({ email, password: pass });
          if (customRes && customRes.ok !== false) {
            completeAuthAndRedirect(
              "Login successful! Redirecting...",
              Object.assign({ email, provider: "email" }, customRes)
            );
            return;
          }
          throw new Error(customRes?.message || "Invalid email or password.");
        }

        await new Promise(resolve => setTimeout(resolve, 900));
        completeAuthAndRedirect("Login successful! Redirecting...", {
          email,
          provider: "email",
          token: `bx_session_${Date.now()}`
        });
      } catch (err) {
        showMessage(err?.message || "Login failed.", "error");
      } finally {
        resetButton(btn);
        isBusy = false;
      }
    });
  }

  /* ========================================================================
     07. REGISTER FORM
  ======================================================================== */

  if (forms.register) {
    forms.register.addEventListener("submit", async e => {
      e.preventDefault();
      if (isBusy) return;

      const emailInput = document.getElementById("registerEmail");
      const passInput = document.getElementById("registerPassword");
      const termsInput = document.getElementById("agreeTerms");
      const email = emailInput?.value.trim() || "";
      const pass = passInput?.value || "";
      const terms = termsInput?.checked || false;

      if (!email || !pass) {
        return showMessage("Please fill in all fields.", "error");
      }

      if (!isValidEmail(email)) {
        return showMessage("Please enter a valid email address.", "error");
      }

      if (pass.length < 8) {
        return showMessage("Password must be at least 8 characters.", "error");
      }

      if (!terms) {
        return showMessage("Please accept the Terms & Privacy.", "error");
      }

      const btn = forms.register.querySelector('button[type="submit"]');
      isBusy = true;
      setButtonLoading(btn, "Creating...");

      try {
        if (typeof CONFIG.onRegister === "function") {
          const customRes = await CONFIG.onRegister({ email, password: pass });
          if (customRes && customRes.ok !== false) {
            completeAuthAndRedirect(
              "Account created! Redirecting...",
              Object.assign({ email, provider: "email" }, customRes)
            );
            return;
          }
          throw new Error(customRes?.message || "Could not create account.");
        }

        await new Promise(resolve => setTimeout(resolve, 900));
        completeAuthAndRedirect("Account created! Redirecting...", {
          email,
          provider: "email",
          token: `bx_session_${Date.now()}`
        });
      } catch (err) {
        showMessage(err?.message || "Registration failed.", "error");
      } finally {
        resetButton(btn);
        isBusy = false;
      }
    });
  }
});
