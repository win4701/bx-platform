/* =========================================================
   BLOXIO ADMIN ENGINE — ULTRA PRO MAX (HARDENED)
========================================================= */

"use strict";

const ADMIN = {
  state: {
    currentTab: "dashboard",
    busy: new Set(),
    user: null
  },

  el: {},

  async init() {
    this.cache();
    this.bindDrawer();

    const ok = await this.protect();
    if (!ok) return;

    this.bindTabs();
    this.bindActions();
    this.bindRealtime();

    this.boot();
  },

  /* =========================================================
     PROTECTION (SUPERADMIN ONLY)
  ========================================================= */

  async protect() {
    const token = localStorage.getItem("token");
    if (!token) {
      this.redirect();
      return false;
    }

    try {
      const res = await fetch("/api/auth/me", {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        },
        cache: "no-store"
      });

      if (!res.ok) {
        this.redirect();
        return false;
      }

      const data = await res.json();
      if (!data?.user || data.user.role !== "superadmin") {
        this.redirect();
        return false;
      }

      this.state.user = data.user;
      if (this.el.identity) {
        this.el.identity.textContent = `${data.user.email} (${data.user.role})`;
      }
      this.log(`ACCESS GRANTED → ${data.user.email}`);
      return true;
    } catch {
      this.redirect();
      return false;
    }
  },

  redirect() {
    location.replace("/");
  },

  /* =========================================================
     CACHE & DRAWER
  ========================================================= */

  cache() {
    this.el.sidebar = $("adminSidebar");
    this.el.backdrop = $("sidebarBackdrop");
    this.el.openSidebar = $("openSidebar");
    this.el.closeSidebar = $("closeSidebar");
    this.el.pageTitle = $("pageTitle");
    this.el.identity = $("adminIdentity");
    this.el.refreshBtn = $("refreshBtn");
    this.el.clearLogs = $("clearLogs");
    this.el.toast = $("toast");

    this.el.tabs = Array.from(document.querySelectorAll(".admin-sidebar nav button"));
    this.el.panels = Array.from(document.querySelectorAll(".tab"));

    this.el.logs = $("logsBox");
    this.el.stats = $("statsBox");
  },

  bindDrawer() {
    const close = () => {
      this.el.sidebar?.classList.remove("open");
      if (this.el.backdrop) this.el.backdrop.hidden = true;
    };

    const open = () => {
      this.el.sidebar?.classList.add("open");
      if (this.el.backdrop) this.el.backdrop.hidden = false;
    };

    this.el.openSidebar?.addEventListener("click", open);
    this.el.closeSidebar?.addEventListener("click", close);
    this.el.backdrop?.addEventListener("click", close);
  },

  boot() {
    this.switchTab("dashboard");
    this.loadStats();
    this.log("ADMIN READY");
  },

  /* =========================================================
     TABS
  ========================================================= */

  bindTabs() {
    this.el.tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        if (tab) {
          this.switchTab(tab);
          this.el.sidebar?.classList.remove("open");
          if (this.el.backdrop) this.el.backdrop.hidden = true;
        }
      });
    });
  },

  switchTab(tab) {
    this.state.currentTab = tab;

    this.el.tabs.forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });

    this.el.panels.forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tab}`);
    });

    if (this.el.pageTitle) {
      this.el.pageTitle.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
    }

    if (tab === "dashboard") {
      this.loadStats();
    }
  },

  /* =========================================================
     ACTIONS
  ========================================================= */

  bindActions() {
    this.el.refreshBtn?.addEventListener("click", () => this.loadStats());

    this.el.clearLogs?.addEventListener("click", () => {
      if (this.el.logs) this.el.logs.replaceChildren();
    });

    /* ===== USERS ===== */
    this.safe("banUser", async () => {
      const userId = this.requiredId("userId");
      if (!confirm(`Ban user #${userId}?`)) return;
      await this.api("/admin/user/ban", { userId });
      this.success(`User #${userId} banned`);
    });

    this.safe("unbanUser", async () => {
      const userId = this.requiredId("userId");
      await this.api("/admin/user/unban", { userId });
      this.success(`User #${userId} unbanned`);
    });

    /* ===== WALLET ===== */
    this.safe("walletAdd", async () => {
      const userId = this.requiredId("walletUser");
      const asset = this.assetVal("walletAsset");
      const amount = this.positiveNum("walletAmount");
      const reason = ($("walletReason")?.value || "").trim() || "admin_credit";
      await this.api("/admin/wallet/add", { userId, asset, amount, reason });
      this.success(`Added ${amount} ${asset} to user #${userId}`);
    });

    this.safe("walletRemove", async () => {
      const userId = this.requiredId("walletUser");
      const asset = this.assetVal("walletAsset");
      const amount = this.positiveNum("walletAmount");
      const reason = ($("walletReason")?.value || "").trim() || "admin_debit";
      if (!confirm(`Remove ${amount} ${asset} from user #${userId}?`)) return;
      await this.api("/admin/wallet/remove", { userId, asset, amount, reason });
      this.success(`Removed ${amount} ${asset} from user #${userId}`);
    });

    /* ===== AIRDROP ===== */
    this.safe("airdropUpdate", async () => {
      const reward = this.positiveNum("airdropValue");
      await this.api("/admin/airdrop/update", { reward });
      this.success("Airdrop updated");
    });

    /* ===== MINING ===== */
    this.safe("miningUpdate", async () => {
      const rate = this.positiveNum("miningRate");
      await this.api("/admin/mining/update", { rate });
      this.success("Mining updated");
    });

    /* ===== MARKET ===== */
    this.safe("marketUpdate", async () => {
      const pair = ($("marketPair")?.value || "BTC_USDT").trim().toUpperCase();
      const price = this.positiveNum("marketPrice");
      await this.api("/admin/market/update", { pair, price });
      this.success(`Market updated (${pair})`);
    });

    /* ===== CASINO ===== */
    this.safe("casinoUpdate", async () => {
      const rtp = this.positiveNum("casinoRtp");
      await this.api("/admin/casino/update", { rtp });
      this.success("Casino RTP updated");
    });
  },

  /* =========================================================
     API WRAPPER
  ========================================================= */

  async api(url, body = {}) {
    if (window.API && typeof window.API.post === "function") {
      const res = await window.API.post(url, body);
      if (!res || res.error) {
        throw new Error(res?.error || "API error");
      }
      this.log(`API OK → ${url}`);
      return res;
    }

    const token = localStorage.getItem("token");
    const res = await fetch(`/api${url}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(body)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }

    this.log(`API OK → ${url}`);
    return data;
  },

  /* =========================================================
     REALTIME (WS)
  ========================================================= */

  bindRealtime() {
    if (!window.WS || typeof window.WS.on !== "function") return;

    window.WS.on("wallet:update", () => this.loadStats());
    window.WS.on("mining:reward", () => this.loadStats());
    window.WS.on("notify", (d) => {
      if (d?.message) this.log(`🔔 ${d.message}`);
    });
  },

  /* =========================================================
     STATS
  ========================================================= */

  async loadStats() {
    if (!this.el.stats) return;

    try {
      let res;
      if (window.API && typeof window.API.get === "function") {
        res = await window.API.get("/admin/dashboard");
      } else {
        const token = localStorage.getItem("token");
        const r = await fetch("/api/admin/dashboard", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store"
        });
        res = await r.json();
      }

      if (!res || res.error) return;

      const items = [
        ["Users", res.users ?? 0],
        ["Volume", res.volume ?? 0],
        ["Revenue", res.revenue ?? 0],
        ["Active", res.active ?? 0]
      ];

      const frag = document.createDocumentFragment();
      for (const [label, val] of items) {
        const card = document.createElement("div");
        card.className = "stat";

        const h4 = document.createElement("h4");
        h4.textContent = label;

        const span = document.createElement("span");
        span.textContent = String(val);

        card.append(h4, span);
        frag.append(card);
      }

      this.el.stats.replaceChildren(frag);
    } catch (e) {
      this.log(`Stats error: ${e.message}`);
    }
  },

  /* =========================================================
     VALIDATION & HELPERS
  ========================================================= */

  requiredId(id) {
    const raw = ($(id)?.value || "").trim();
    if (!/^\d+$/.test(raw)) {
      throw new Error("Invalid User ID");
    }
    return Number(raw);
  },

  assetVal(id) {
    const val = ($(id)?.value || "").trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,16}$/.test(val)) {
      throw new Error("Invalid asset symbol");
    }
    return val;
  },

  positiveNum(id) {
    const n = Number($(id)?.value);
    if (!Number.isFinite(n) || n <= 0) {
      throw new Error("Amount/value must be greater than 0");
    }
    return n;
  },

  safe(id, fn) {
    const btn = $(id);
    if (!btn) return;

    btn.addEventListener("click", async () => {
      if (this.state.busy.has(id)) return;

      this.state.busy.add(id);
      btn.disabled = true;

      try {
        await fn();
      } catch (e) {
        this.error(e?.message || "Action failed");
      } finally {
        this.state.busy.delete(id);
        btn.disabled = false;
      }
    });
  },

  showToast(msg, type = "ok") {
    if (!this.el.toast) return;
    this.el.toast.textContent = msg;
    this.el.toast.className = `toast ${type}`;
    this.el.toast.hidden = false;
  },

  log(msg) {
    if (!this.el.logs) return;
    const line = document.createElement("div");
    line.className = "log-line";
    line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    this.el.logs.prepend(line);
  },

  success(msg) {
    this.log(`✅ ${msg}`);
    this.showToast(msg, "ok");
  },

  error(msg) {
    this.log(`❌ ${msg}`);
    this.showToast(msg, "err");
  }
};

function $(id) {
  return document.getElementById(id);
}

window.addEventListener("DOMContentLoaded", () => {
  ADMIN.init();
});
