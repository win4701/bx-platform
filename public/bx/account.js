/*!
 * BLOXIO Account Management Controller — V3.2 (Refactored & Enhanced)
 * File: /public/bx/account.js
 * Profile + Settings + Account Preferences + Security Center Events
 * No invented API endpoints or security mutations.
 */
(function (window, document) {
  "use strict";

  if (window.BX_ACCOUNT?.initialized) return;

  const VERSION = "3.2.0";
  const STORAGE_KEY = "bloxio.account.preferences.v1";
  const EMPTY = "—";

  /* ========================================================================
     01. CONFIGURATION
  ======================================================================== */

  const preferenceMap = {
    motionToggle: { key: "motion", attribute: "data-motion", enabled: "on", disabled: "off", defaultValue: true },
    soundToggle: { key: "sound", attribute: "data-sound", enabled: "on", disabled: "off", defaultValue: true },
    compactToggle: { key: "compact", attribute: "data-compact", enabled: "on", disabled: "off", defaultValue: false },
    videoToggle: { key: "video", attribute: "data-video", enabled: "on", disabled: "off", defaultValue: true },
    particlesToggle: { key: "particles", attribute: "data-particles", enabled: "on", disabled: "off", defaultValue: true },
    blurToggle: { key: "blur", attribute: "data-blur", enabled: "on", disabled: "off", defaultValue: true },
    reduceMotionToggle: { key: "reduceMotion", attribute: "data-reduced-motion", enabled: "on", disabled: "off", defaultValue: false }
  };

  const profileFields = {
    profileDisplayName: ["displayName", "display_name", "fullName", "full_name", "name", "username"],
    profileEmail: ["email"],
    profileNameValue: ["displayName", "display_name", "fullName", "full_name", "name", "username"],
    profileEmailValue: ["email"],
    profilePhoneValue: ["phone", "phoneNumber", "phone_number", "mobile"],
    profileAccountId: ["accountId", "account_id", "userId", "user_id", "id"],
    profileCreatedAt: ["createdAt", "created_at", "registeredAt", "registered_at", "joinDate"],
    profileVipBadge: ["vip", "vipLevel", "vip_level"],
    profileVipLevel: ["vip", "vipLevel", "vip_level"],
    profileStatusBadge: ["accountStatus", "account_status", "status"],
    profileMembershipStatus: ["membershipStatus", "membership_status", "accountStatus", "account_status"],
    profileVerification: ["verificationStatus", "verification_status", "kycStatus", "kyc_status", "isVerified", "verified"],
    profileKycStatus: ["kycStatus", "kyc_status", "verificationStatus", "verification_status", "isVerified", "verified"],
    profileEmailVerifyState: ["emailVerified", "email_verified", "isEmailVerified"],
    profileReferralCode: ["referralCode", "referral_code", "inviteCode", "invite_code"],
    profileTwoFactor: ["twoFactorEnabled", "two_factor_enabled", "twoFA", "two_fa"],
    profileEmailVerification: ["emailVerified", "email_verified", "isEmailVerified"],
    profileSecurityStatus: ["securityStatus", "security_status"]
  };

  /* ========================================================================
     02. STORAGE HELPERS
  ======================================================================== */

  const storage = {
    read(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write(key, value) {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
        return true;
      } catch {
        return false;
      }
    }
  };

  function parseObject(value) {
    if (!value || typeof value !== "string") return null;
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function readPreferences() {
    return parseObject(storage.read(STORAGE_KEY)) || {};
  }

  function writePreferences(preferences) {
    return storage.write(STORAGE_KEY, JSON.stringify(preferences));
  }

  /* ========================================================================
     03. AUTHENTICATION & USER DATA
  ======================================================================== */

  function isAuthenticated() {
    const authState = window.AUTH?.state;
    if (authState) {
      return Boolean(authState.authenticated && authState.token);
    }
    return Boolean(storage.read("token") || storage.read("accessToken"));
  }

  function getUser() {
    if (!isAuthenticated()) return null;
    const authUser = window.AUTH?.state?.user;
    if (authUser && typeof authUser === "object") return authUser;
    return parseObject(storage.read("user"));
  }

  function firstValue(user, keys) {
    for (const key of keys) {
      const value = user?.[key];
      if (value !== undefined && value !== null && value !== "") {
        return value;
      }
    }
    return null;
  }

  function formatValue(key, value) {
    if (value === null || value === undefined || value === "") return EMPTY;

    if (key === "profileVipBadge" || key === "profileVipLevel") {
      return /^vip\s*/i.test(String(value)) ? String(value) : `VIP ${value}`;
    }

    if (key === "profileKycStatus") {
      if (typeof value === "boolean") return value ? "Verified" : "Not verified";
      return String(value);
    }

    if (key === "profileEmailVerifyState") {
      if (typeof value === "boolean") return value ? "Verified" : "Unconfirmed";
      return String(value);
    }

    if (["profileVerification", "profileEmailVerification", "profileTwoFactor"].includes(key) && typeof value === "boolean") {
      return value ? "Enabled" : "Not enabled";
    }

    if (key === "profileCreatedAt") {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
    }

    return String(value);
  }

  function setText(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  /* ========================================================================
     04. PROFILE & SECURITY CENTER RENDERING
  ======================================================================== */

  function renderSecurityCenter() {
    const user = getUser();
    const authenticated = isAuthenticated();

    const twoFactorRaw = firstValue(user, ["twoFactorEnabled", "two_factor_enabled", "twoFA", "two_fa"]);
    const deviceTrustRaw = firstValue(user, ["deviceTrust", "device_trust", "trustedDevice", "trusted_device"]);
    const sessionsRaw = firstValue(user, ["activeSessions", "active_sessions", "sessionsCount", "sessions_count", "sessions"]);

    const twoFactorText = twoFactorRaw == null
      ? (authenticated ? "Not enabled" : EMPTY)
      : (typeof twoFactorRaw === "boolean" ? (twoFactorRaw ? "Enabled" : "Not enabled") : String(twoFactorRaw));

    const deviceTrustText = deviceTrustRaw == null
      ? (authenticated ? "Standard" : EMPTY)
      : (typeof deviceTrustRaw === "boolean" ? (deviceTrustRaw ? "Trusted" : "Standard") : String(deviceTrustRaw));

    const sessionsText = sessionsRaw == null
      ? (authenticated ? "Current session" : EMPTY)
      : (Array.isArray(sessionsRaw) ? `${sessionsRaw.length} active` : String(sessionsRaw));

    setText("security2faValue", twoFactorText);
    setText("securityDeviceTrustValue", deviceTrustText);
    setText("securitySessionsValue", sessionsText);

    const twoFactorBtn = document.getElementById("security2faBtn");
    if (twoFactorBtn) {
      twoFactorBtn.textContent = twoFactorRaw === true ? "Manage" : "Enable";
    }
  }

  function setSecurityFeedback(message, state = "info") {
    const el = document.getElementById("securityCenterStatus");
    if (!el) return;
    el.textContent = String(message || "");
    el.dataset.state = state;
    el.hidden = !message;
  }

  function bindSecurityCenter() {
    const buttons = document.querySelectorAll("#settings [data-security-action]");
    buttons.forEach(btn => {
      if (btn.dataset.securityBound === "true") return;
      btn.dataset.securityBound = "true";

      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-security-action");
        const authenticated = isAuthenticated();

        if (!authenticated) {
          setSecurityFeedback("Sign in to manage account security settings.", "warning");
          if (typeof window.AUTH?.openAuth === "function") {
            window.AUTH.openAuth("login");
          }
        }

        const detail = {
          action,
          authenticated,
          user: getUser(),
          timestamp: Date.now()
        };

        window.dispatchEvent(new CustomEvent("bx:security:action", { detail }));

        if (!authenticated) return;

        if (action === "2fa") {
          setText("security2faValue", "Pending verification");
          setSecurityFeedback("Two-factor authentication workflow dispatched.", "info");
        } else if (action === "device-trust") {
          setText("securityDeviceTrustValue", "Current browser active");
          setSecurityFeedback("Device trust inspection dispatched.", "info");
        } else if (action === "sessions") {
          setText("securitySessionsValue", "Current session active");
          setSecurityFeedback("Active session details dispatched.", "info");
        }
      });
    });
  }

  function renderProfile() {
    const user = getUser();
    const authenticated = isAuthenticated();

    Object.entries(profileFields).forEach(([id, keys]) => {
      const raw = user ? firstValue(user, keys) : null;
      let value = formatValue(id, raw);

      if (id === "profileStatusBadge" && raw != null) {
        value = `Account status: ${formatValue(id, raw)}`;
      }

      if (id === "profileDisplayName" && raw == null) {
        value = authenticated ? EMPTY : "Sign in to view your profile";
      }

      if (id === "profileEmail" && raw == null) {
        value = authenticated ? EMPTY : "Sign in to view account details";
      }

      if (id === "profileVipBadge" && raw == null) {
        value = "VIP —";
      }

      if (id === "profileStatusBadge" && raw == null) {
        value = "Account status: —";
      }

      if (id === "profileKycStatus" && raw == null) {
        value = "Not verified";
      }

      if (id === "profileEmailVerifyState" && raw == null) {
        value = "Unconfirmed";
      }

      setText(id, value);
    });

    const avatar = document.getElementById("profileAvatar");
    if (avatar) {
      const name = firstValue(user, ["displayName", "display_name", "fullName", "full_name", "name", "username"]);
      const initials = name
        ? String(name).trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase()
        : "BX";
      avatar.textContent = initials || "BX";

      const image = firstValue(user, ["avatarUrl", "avatar_url", "avatar", "photoURL", "photo_url"]);
      if (image && /^https:\/\//i.test(String(image))) {
        avatar.style.backgroundImage = `url("${String(image).replace(/["\\\n\r]/g, "")}")`;
        avatar.classList.add("has-avatar-image");
      } else {
        avatar.style.backgroundImage = "";
        avatar.classList.remove("has-avatar-image");
      }
    }

    renderSecurityCenter();
    return Boolean(user);
  }

  /* ========================================================================
     05. PREFERENCES & GLOBAL SETTINGS
  ======================================================================== */

  function setToggle(button, enabled) {
    if (!button) return;

    button.classList.toggle("active", enabled);
    button.setAttribute("aria-pressed", String(enabled));

    const icon = button.querySelector(".bxs-toggle-icon");
    if (icon) {
      icon.setAttribute("data-state", enabled ? "on" : "off");
    }

    let textNode = Array.from(button.childNodes).find(
      node => node.nodeType === 3 && node.textContent.trim()
    );

    if (!textNode) {
      textNode = document.createTextNode("");
      button.insertBefore(textNode, button.firstChild);
    }

    textNode.textContent = enabled ? "ON" : "OFF";
  }

  function applyPreference(config, enabled) {
    document.body.setAttribute(config.attribute, enabled ? config.enabled : config.disabled);

    if (config.key === "video") {
      document.querySelectorAll("video.bg-video").forEach(video => {
        if (!enabled) {
          video.pause();
        } else if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
          const result = video.play();
          if (result?.catch) result.catch(() => {});
        }
      });
    }

    if (config.key === "particles") {
      document.querySelectorAll(".bg-particles").forEach(node => {
        node.hidden = !enabled;
      });
    }

    if (config.key === "blur") {
      document.documentElement.classList.toggle("bloxio-no-blur", !enabled);
    }

    if (config.key === "compact") {
      document.documentElement.classList.toggle("bloxio-compact", enabled);
    }

    if (config.key === "reduceMotion" || config.key === "motion") {
      const preferences = readPreferences();
      const reduced = preferences.reduceMotion === true || preferences.motion === false;
      document.documentElement.classList.toggle("bloxio-reduced-motion", reduced);
    }
  }

  function installPreferenceStyles() {
    if (document.getElementById("bx-account-preference-styles")) return;

    const style = document.createElement("style");
    style.id = "bx-account-preference-styles";
    style.textContent = `
      html.bloxio-no-blur *,
      html.bloxio-no-blur *::before,
      html.bloxio-no-blur *::after {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }

      html.bloxio-reduced-motion *,
      html.bloxio-reduced-motion *::before,
      html.bloxio-reduced-motion *::after {
        animation-duration: .01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: .01ms !important;
        scroll-behavior: auto !important;
      }

      html.bloxio-compact .enterprise-card,
      html.bloxio-compact .profile-card,
      html.bloxio-compact .setting-row,
      html.bloxio-compact .perf-row {
        padding: 10px !important;
      }

      .security-status-note {
        margin-top: 12px;
        padding: 10px 12px;
        border: 1px solid rgba(184, 245, 106, 0.22);
        border-radius: 10px;
        background: rgba(184, 245, 106, 0.05);
        color: var(--bx-color-text-muted);
        font-size: .76rem;
      }
    `;
    document.head?.appendChild(style);
  }

  function syncGlobalLocaleButtons() {
    const activeLang = (
      window.BX_I18N?.lang ||
      storage.read("lang") ||
      document.getElementById("currentLocale")?.textContent ||
      "EN"
    ).toUpperCase();

    document.querySelectorAll(".locale-grid button[data-lang], #localeMenu button[data-lang]").forEach(btn => {
      const code = String(btn.getAttribute("data-lang") || "").toUpperCase();
      btn.classList.toggle("active", code === activeLang);
      btn.setAttribute("aria-pressed", String(code === activeLang));
    });
  }

  function bindGlobalLocale() {
    document.querySelectorAll(".locale-grid button[data-lang]").forEach(btn => {
      if (btn.dataset.accountLocaleBound === "true") return;
      btn.dataset.accountLocaleBound = "true";
      btn.addEventListener("click", () => {
        const lang = String(btn.getAttribute("data-lang") || "").toUpperCase();
        if (!lang) return;
        storage.write("lang", lang);
        if (typeof window.setLanguage === "function") {
          window.setLanguage(lang);
        } else if (window.BX_I18N?.setLang) {
          window.BX_I18N.setLang(lang);
        } else {
          setText("currentLocale", lang);
        }
        syncGlobalLocaleButtons();
      });
    });
    syncGlobalLocaleButtons();
  }

  function initPreferences() {
    installPreferenceStyles();

    const stored = readPreferences();
    const themeButton = document.getElementById("themeToggle");

    if (themeButton) {
      themeButton.disabled = true;
      themeButton.setAttribute("aria-disabled", "true");
      themeButton.title = "The current project stylesheet provides the dark theme only.";
    }

    Object.entries(preferenceMap).forEach(([id, config]) => {
      const button = document.getElementById(id);
      if (!button) return;

      const existingAttribute = document.body.getAttribute(config.attribute);
      const initial = typeof stored[config.key] === "boolean"
        ? stored[config.key]
        : existingAttribute
          ? existingAttribute === config.enabled
          : config.defaultValue;

      setToggle(button, initial);
      applyPreference(config, initial);

      if (button.dataset.accountBound === "true") return;
      button.dataset.accountBound = "true";

      button.addEventListener("click", () => {
        const next = button.getAttribute("aria-pressed") !== "true";
        const current = readPreferences();
        current[config.key] = next;
        writePreferences(current);
        setToggle(button, next);
        applyPreference(config, next);
        window.dispatchEvent(new CustomEvent("bx:preference-change", {
          detail: { key: config.key, value: next }
        }));
      });
    });

    bindGlobalLocale();
  }

  /* ========================================================================
     06. VERSION, PWA & SYSTEM STATUS
  ======================================================================== */

  function updateAppVersion() {
    const versionNode = document.getElementById("appVersion");
    if (versionNode) versionNode.textContent = VERSION;
  }

  async function copyVersion() {
    const versionNode = document.getElementById("appVersion");
    const button = document.getElementById("copyAppVersion");
    const value = versionNode?.textContent?.trim();

    if (!value || value === EMPTY) return false;

    try {
      if (window.navigator.clipboard?.writeText) {
        await window.navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("textarea");
        input.value = value;
        input.setAttribute("readonly", "");
        input.style.position = "absolute";
        input.style.left = "-9999px";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand?.("copy");
        input.remove();
        if (!copied) return false;
      }

      if (button) button.setAttribute("data-copy-state", "success");
      return true;
    } catch {
      if (button) button.setAttribute("data-copy-state", "error");
      return false;
    }
  }

  function bindCopyVersion() {
    const button = document.getElementById("copyAppVersion");
    if (!button || button.dataset.accountBound === "true") return;
    button.dataset.accountBound = "true";
    button.addEventListener("click", copyVersion);
  }

  let installPrompt = null;

  function bindPwaInstall() {
    const button = document.getElementById("installPwaBtn");
    if (!button || button.dataset.accountBound === "true") return;
    button.dataset.accountBound = "true";

    const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches || Boolean(window.navigator.standalone);
    setText("pwaInstallState", isStandalone ? "Installed" : "Ready");

    window.addEventListener("beforeinstallprompt", event => {
      event.preventDefault();
      installPrompt = event;
      button.disabled = false;
      setText("pwaInstallState", "Available");
    });

    button.addEventListener("click", async () => {
      if (!installPrompt) {
        setText("pwaInstallState", isStandalone ? "Installed" : "Not available in this browser");
        return;
      }

      button.disabled = true;
      installPrompt.prompt();

      try {
        const choice = await installPrompt.userChoice;
        setText("pwaInstallState", choice?.outcome === "accepted" ? "Installed" : "Not installed");
      } catch {
        setText("pwaInstallState", "Installation unavailable");
      }

      installPrompt = null;
      button.disabled = false;
    });

    window.addEventListener("appinstalled", () => {
      setText("pwaInstallState", "Installed");
    });
  }

  async function updateStorageStats() {
    const storageBoxes = document.querySelectorAll("#settings .storage-grid > div strong");
    if (storageBoxes.length < 3) return;

    let keysCount = 0;
    try {
      keysCount = window.localStorage.length;
    } catch {
      keysCount = 0;
    }

    let sizeLabel = `${keysCount} keys`;
    if (window.navigator.storage?.estimate) {
      try {
        const est = await window.navigator.storage.estimate();
        if (typeof est.usage === "number") {
          const kb = (est.usage / 1024).toFixed(1);
          sizeLabel = `${kb} KB`;
        }
      } catch {
        // Fallback to key count
      }
    }

    storageBoxes[0].textContent = sizeLabel;
    storageBoxes[1].textContent = window.BLOXIO_ICONS ? "Ready" : "Default";
    storageBoxes[2].textContent = navigator.onLine ? "Synced" : "Offline";
  }

  function updateSystemStatus() {
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    setText("systemEnvironment", isLocal ? "Local" : "Production");
    setText("systemHealth", navigator.onLine ? "Healthy" : "Degraded");

    setText("pwaCacheState", navigator.onLine ? "Active" : "Offline");
    setText("pwaSyncState", "serviceWorker" in navigator ? "Enabled" : "Disabled");
    setText("pwaPushState", "Notification" in window && Notification.permission === "granted" ? "Granted" : "Disabled");

    setText("apiStatus", window.API ? "Online" : "Offline");
    setText("wsStatus", window.WS ? "Online" : "Offline");
    setText("marketEngineStatus", window.MARKET ? "Ready" : "Idle");
    setText("walletEngineStatus", window.WALLET ? "Ready" : "Idle");
    setText("miningEngineStatus", window.MINING ? "Ready" : "Idle");
    setText("casinoEngineStatus", window.CASINO ? "Ready" : "Idle");

    updateStorageStats();
  }

  function bindClearCache() {
    const button = document.getElementById("clearCacheBtn");
    if (!button || button.dataset.accountBound === "true") return;
    button.dataset.accountBound = "true";

    button.addEventListener("click", () => {
      const token = storage.read("token");
      const accessToken = storage.read("accessToken");
      const prefs = storage.read(STORAGE_KEY);
      const lang = storage.read("lang");

      try {
        window.localStorage.clear();
      } catch {
        // Ignore storage errors
      }

      if (token) storage.write("token", token);
      if (accessToken) storage.write("accessToken", accessToken);
      if (prefs) storage.write(STORAGE_KEY, prefs);
      if (lang) storage.write("lang", lang);

      setText("pwaCacheState", "Cleared");
      updateStorageStats();
      window.dispatchEvent(new CustomEvent("bx:cache-cleared"));
    });
  }

  /* ========================================================================
     07. AUTH & GLOBAL UPDATES
  ======================================================================== */

  function bindAuthUpdates() {
    const userToolbar = document.getElementById("userToolbar");
    if (userToolbar && typeof window.MutationObserver === "function") {
      const observer = new window.MutationObserver(renderProfile);
      observer.observe(userToolbar, { attributes: true, attributeFilter: ["class"] });
    }

    ["bx:auth:changed", "bx:auth:updated", "auth:login", "auth:updated"].forEach(type => {
      window.addEventListener(type, renderProfile);
    });

    window.addEventListener("storage", event => {
      if (!event.key || ["user", "token", "accessToken"].includes(event.key)) {
        renderProfile();
      }
      if (!event.key || event.key === STORAGE_KEY) {
        initPreferences();
      }
      if (!event.key || event.key === "lang") {
        syncGlobalLocaleButtons();
      }
    });

    window.addEventListener("online", updateSystemStatus);
    window.addEventListener("offline", updateSystemStatus);

    window.addEventListener("focus", () => {
      renderProfile();
      updateSystemStatus();
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        renderProfile();
        updateSystemStatus();
      }
    });
  }

  /* ========================================================================
     08. INITIALIZATION
  ======================================================================== */

  function init() {
    if (window.BX_ACCOUNT?.initialized) return window.BX_ACCOUNT;

    updateAppVersion();
    initPreferences();

    bindCopyVersion();
    bindPwaInstall();
    bindClearCache();
    bindAuthUpdates();
    bindSecurityCenter();

    renderProfile();
    updateSystemStatus();

    const api = {
      initialized: true,
      version: VERSION,
      renderProfile,
      renderSecurityCenter,
      getUser,
      getPreferences: readPreferences,
      updateSystemStatus,

      setPreference(key, value) {
        const entry = Object.values(preferenceMap).find(item => item.key === key);
        if (!entry || typeof value !== "boolean") return false;

        const preferences = readPreferences();
        preferences[key] = value;
        writePreferences(preferences);

        const id = Object.keys(preferenceMap).find(buttonId => preferenceMap[buttonId] === entry);
        setToggle(document.getElementById(id), value);
        applyPreference(entry, value);
        return true;
      },

      copyVersion
    };

    window.BX_ACCOUNT = api;
    document.documentElement.setAttribute("data-account-controller", VERSION);

    return api;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window, document);
