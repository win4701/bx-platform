/* =========================================================
   FILE: public/bx/services/auth-feed.js
   BLOXIO AUTH ENGINE 2026 (Backend Connected)
========================================================= */

export const AuthFeed = (function () {
  const listeners = new Set();

  const state = {
    authenticated: false,
    loading: false,
    user: null,
    session: null,
    vip: "Bronze",
    verified: false,
    lastLogin: null,
    updatedAt: 0
  };

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach((callback) => {
      try {
        callback(getState());
      } catch (error) {
        console.error("AUTH_FEED", error);
      }
    });
    updateUI();
    saveSession();
  }

  function saveSession() {
    try {
      localStorage.setItem(
        "bx_auth",
        JSON.stringify({
          authenticated: state.authenticated,
          user: state.user,
          session: state.session,
          vip: state.vip,
          verified: state.verified
        })
      );
    } catch (_) {}
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem("bx_auth");
      if (!raw) return;
      const saved = JSON.parse(raw);
      state.authenticated = Boolean(saved.authenticated);
      state.user = saved.user || null;
      state.session = saved.session || null;
      state.vip = saved.vip || "Bronze";
      state.verified = Boolean(saved.verified);
    } catch (_) {}
  }

  function applyAuthResponse(data = {}) {
    const access = data.accessToken || data.token || "";
    const refresh = data.refreshToken || "";

    if (access && window.API?.setToken) {
      window.API.setToken(access);
    }

    if (refresh) {
      try {
        localStorage.setItem("refreshToken", refresh);
      } catch (_) {}
    }

    const u = data.user || null;
    state.authenticated = Boolean(u || access);
    state.user = u;
    state.verified = Boolean(u?.emailVerified);
    state.vip = u?.vip || state.vip || "Bronze";
    state.lastLogin = Date.now();
    state.session = state.authenticated
      ? {
          id: u?.uuid || crypto.randomUUID(),
          device: typeof navigator !== "undefined" ? navigator.userAgent : "web",
          createdAt: Date.now(),
          lastSeen: Date.now()
        }
      : null;
  }

  async function register(payload = {}) {
    state.loading = true;
    emit();

    try {
      if (!window.API?.post) {
        throw new Error("api_unavailable");
      }

      const res = await window.API.post("/auth/register", {
        email: payload.email,
        password: payload.password,
        username: payload.username
      });

      if (!res?.success) {
        throw new Error(res?.error || "register_failed");
      }

      state.user = res.user || null;
      state.verified = false;
      emit();

      window.dispatchEvent(
        new CustomEvent("bx:register-success", { detail: state.user })
      );

      return { success: true, user: state.user, data: res };
    } catch (error) {
      return { success: false, error: error.message || "register_failed" };
    } finally {
      state.loading = false;
      emit();
    }
  }

  async function login(payload = {}) {
    state.loading = true;
    emit();

    try {
      if (!window.API?.post) {
        throw new Error("api_unavailable");
      }

      const res = await window.API.post("/auth/login", {
        email: payload.email,
        password: payload.password,
        deviceId: payload.deviceId
      });

      if (!res?.success) {
        throw new Error(res?.error || "login_failed");
      }

      applyAuthResponse(res);
      emit();

      window.dispatchEvent(
        new CustomEvent("bx:login-success", { detail: state.user })
      );

      return { success: true, user: state.user };
    } catch (error) {
      return { success: false, error: error.message || "login_failed" };
    } finally {
      state.loading = false;
      emit();
    }
  }

  async function refreshSession() {
    try {
      const currentToken = window.API?.token?.();
      if (!currentToken) return false;

      const res = await window.API.get("/auth/me");
      if (res?.success && res.user) {
        state.authenticated = true;
        state.user = res.user;
        state.verified = Boolean(res.user.emailVerified);
        emit();
        return true;
      }
    } catch (_) {}
    return false;
  }

  function logout() {
    const refresh = localStorage.getItem("refreshToken");
    if (refresh && window.API?.post) {
      window.API.post("/auth/logout", { refreshToken: refresh }).catch(() => {});
    }

    window.API?.logout?.();
    state.authenticated = false;
    state.user = null;
    state.session = null;
    state.vip = "Bronze";
    state.verified = false;
    emit();

    window.dispatchEvent(new CustomEvent("bx:logout"));
  }

  function updateProfile(payload = {}) {
    if (!state.user) return;
    Object.assign(state.user, payload);
    if (payload.vip) state.vip = payload.vip;
    if (typeof payload.verified === "boolean") state.verified = payload.verified;
    emit();
  }

  function setVIP(level) {
    state.vip = level;
    if (state.user) state.user.vip = level;
    emit();
  }

  function getVIP() {
    return state.vip;
  }

  function verifyAccount() {
    state.verified = true;
    if (state.user) state.user.verified = true;
    emit();
  }

  function bindSocket() {
    window.WS?.on?.("auth:update", (payload) => {
      updateProfile(payload);
    });
  }

  function updateUI() {
    const title = document.getElementById("authTitle");
    const loginBtn = document.getElementById("loginBtn");
    const registerBtn = document.getElementById("registerBtn");
    const switchText = document.getElementById("switchText");

    if (state.authenticated && state.user) {
      if (title) title.textContent = `Welcome ${state.user.username}`;
      if (loginBtn) loginBtn.style.display = "none";
      if (registerBtn) registerBtn.textContent = "Logout";
      if (switchText) switchText.textContent = `${state.vip} Member`;
    } else {
      if (title) title.textContent = "Authentication";
      if (loginBtn) loginBtn.style.display = "inline-flex";
      if (registerBtn) registerBtn.textContent = "Register";
      if (switchText) switchText.textContent = "Create Account";
    }
  }

  function bindForms() {
    const registerBtn = document.getElementById("registerBtn");
    registerBtn?.addEventListener("click", () => {
      if (state.authenticated) {
        logout();
      }
    });
  }

  function restore() {
    loadSession();
    if (window.API?.token?.()) {
      refreshSession().then((ok) => {
        if (!ok) emit();
      });
    } else if (state.authenticated) {
      emit();
    }
  }

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => listeners.delete(callback);
  }

  function getState() {
    return {
      authenticated: state.authenticated,
      loading: state.loading,
      user: state.user,
      session: state.session,
      vip: state.vip,
      verified: state.verified,
      lastLogin: state.lastLogin,
      updatedAt: state.updatedAt
    };
  }

  function init() {
    restore();
    bindForms();
    bindSocket();
    emit();
  }

  return {
    init,
    login,
    logout,
    register,
    refreshSession,
    subscribe,
    getState,
    updateProfile,
    verifyAccount,
    setVIP,
    getVIP
  };
})();

window.AuthFeed = AuthFeed;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => AuthFeed.init());
} else {
  AuthFeed.init();
}
