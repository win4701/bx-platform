/* =========================================================
   BLOXIO VIP ENGINE — V7 (Profile, Casino, Airdrop + Mining VIP + EUBX & STR)
   File: public/bx/vip.js
   BX + XBC + EUBX + STR ECOSYSTEM | 10 LEVELS
========================================================= */

window.BXVIP = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const STORAGE_KEY = "bx_vip_v7";

  const LEVELS = [
    { id: 0, name: "VIP0", xp: 0, cashback: 0.25, rakeback: 0.25, mining: 1.00 },
    { id: 1, name: "VIP1", xp: 1000, cashback: 0.50, rakeback: 0.50, mining: 1.05 },
    { id: 2, name: "VIP2", xp: 5000, cashback: 0.75, rakeback: 0.75, mining: 1.10 },
    { id: 3, name: "VIP3", xp: 15000, cashback: 1.00, rakeback: 1.00, mining: 1.20 },
    { id: 4, name: "VIP4", xp: 35000, cashback: 1.50, rakeback: 1.50, mining: 1.35 },
    { id: 5, name: "VIP5", xp: 75000, cashback: 2.00, rakeback: 2.00, mining: 1.50 },
    { id: 6, name: "VIP6", xp: 150000, cashback: 3.00, rakeback: 3.00, mining: 1.75 },
    { id: 7, name: "VIP7", xp: 300000, cashback: 4.00, rakeback: 4.00, mining: 2.00 },
    { id: 8, name: "VIP8", xp: 600000, cashback: 5.00, rakeback: 5.00, mining: 2.50 },
    { id: 9, name: "VIP9", xp: 1200000, cashback: 7.00, rakeback: 7.00, mining: 3.00 },
    { id: 10, name: "VIP10", xp: 2500000, cashback: 10.00, rakeback: 10.00, mining: 5.00 }
  ];

  const listeners = new Set();
  const history = [];

  const state = {
    level: 0,
    name: "VIP0",
    xp: 0,
    nextXP: 1000,
    cashback: 0.25,
    rakeback: 0.25,
    miningBoost: 1,
    miningDailyBonusEUBX: 1,
    miningDailyBonusSTR: 5,
    dailyBX: 5,
    weeklyBX: 25,
    monthlyBX: 100,
    dailyXBC: 2,
    weeklyXBC: 10,
    monthlyXBC: 50,
    dailyEUBX: 3,
    weeklyEUBX: 15,
    monthlyEUBX: 60,
    dailySTR: 10,
    weeklySTR: 50,
    monthlySTR: 200,
    totalRewards: 0,
    updatedAt: 0,
    lastClaim: {
      daily: 0,
      weekly: 0,
      monthly: 0
    }
  };

  let mockInterval = null;
  let initialized = false;

  /* ========================================================================
     02. UTILITIES
  ======================================================================== */

  function uuid() {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
      }
    } catch (_) {}
    return "vip-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach((callback) => {
      try {
        callback(getState());
      } catch (error) {
        console.error("[VIP_ENGINE]", error);
      }
    });
    updateUI();
    save();
  }

  /* ========================================================================
     03. STORAGE
  ======================================================================== */

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          xp: state.xp,
          level: state.level,
          totalRewards: state.totalRewards,
          lastClaim: state.lastClaim,
          history: history.slice(0, 50)
        })
      );
    } catch (error) {
      console.warn("[VIP] Failed to save state:", error);
    }
  }

  function load() {
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem("bx_vip_v6") ||
        localStorage.getItem("bx_vip_v5") ||
        localStorage.getItem("bx_vip_v4");
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;

      state.xp = Number(data.xp) || 0;
      state.totalRewards = Number(data.totalRewards) || 0;
      if (Array.isArray(data.history)) {
        history.splice(0, history.length, ...data.history);
      }
      if (data.lastClaim && typeof data.lastClaim === "object") {
        state.lastClaim = {
          daily: Number(data.lastClaim.daily) || 0,
          weekly: Number(data.lastClaim.weekly) || 0,
          monthly: Number(data.lastClaim.monthly) || 0
        };
      }
    } catch (error) {
      console.warn("[VIP] Failed to load state:", error);
    }
  }

  /* ========================================================================
     04. LEVEL, MINING VIP & REWARDS MANAGEMENT
  ======================================================================== */

  function updateLevel() {
    let current = LEVELS[0];

    LEVELS.forEach((level) => {
      if (state.xp >= level.xp) {
        current = level;
      }
    });

    const oldLevel = state.level;

    state.level = current.id;
    state.name = current.name;
    state.cashback = current.cashback;
    state.rakeback = current.rakeback;
    state.miningBoost = current.mining;

    const next = LEVELS[current.id + 1];
    state.nextXP = next ? next.xp : current.xp;

    calculateRewards();

    if (oldLevel !== state.level) {
      levelUp();
    }
  }

  function calculateRewards() {
    state.dailyBX = 5 + state.level * 2;
    state.weeklyBX = 25 + state.level * 15;
    state.monthlyBX = 100 + state.level * 100;

    state.dailyXBC = 2 + state.level;
    state.weeklyXBC = 10 + state.level * 5;
    state.monthlyXBC = 50 + state.level * 25;

    state.dailyEUBX = 3 + state.level * 2;
    state.weeklyEUBX = 15 + state.level * 10;
    state.monthlyEUBX = 60 + state.level * 40;

    state.dailySTR = 10 + state.level * 5;
    state.weeklySTR = 50 + state.level * 25;
    state.monthlySTR = 200 + state.level * 100;

    state.miningDailyBonusEUBX = Number((1 + state.level * 0.5).toFixed(2));
    state.miningDailyBonusSTR = 5 + state.level * 3;
  }

  function levelUp() {
    history.unshift({
      id: uuid(),
      type: "level-up",
      level: state.name,
      time: Date.now()
    });

    if (window.BXNotifications) {
      window.BXNotifications.success("VIP Level Up", `Congratulations! You reached ${state.name}`);
    }

    window.dispatchEvent(
      new CustomEvent("bx:vip-upgrade", {
        detail: getState()
      })
    );
  }

  /* ========================================================================
     05. XP, MINING VIP & CASINO/REWARD HELPERS
  ======================================================================== */

  function addXP(amount) {
    const value = Number(amount) || 0;
    if (value <= 0) return;

    state.xp += value;
    updateLevel();
    emit();
  }

  function setXP(amount) {
    state.xp = Math.max(0, Number(amount) || 0);
    updateLevel();
    emit();
  }

  function getMiningYield(baseAmount, coin = "EUBX") {
    const base = Math.max(0, Number(baseAmount) || 0);
    const boosted = Number((base * state.miningBoost).toFixed(4));
    return {
      coin: String(coin || "EUBX").toUpperCase(),
      baseAmount: base,
      boostedAmount: boosted,
      multiplier: state.miningBoost
    };
  }

  function applyMiningVIPBoost(detail = {}) {
    const baseAmount = Number(detail.amount ?? detail.reward ?? detail.yield ?? 0);
    const requestedCoin = String(detail.coin || detail.currency || "").toUpperCase();

    if (baseAmount > 0 && state.miningBoost > 1) {
      const extraAmount = Number((baseAmount * (state.miningBoost - 1)).toFixed(4));
      if (extraAmount > 0) {
        const targetCoin = requestedCoin || "EUBX";
        credit(targetCoin, extraAmount);
      }
    }

    if (detail.includeBonusCoins) {
      credit("EUBX", state.miningDailyBonusEUBX);
      credit("STR", state.miningDailyBonusSTR);
    }

    return getMiningYield(baseAmount, requestedCoin || "EUBX");
  }

  function calculateCasinoReward(wagerAmount, coin = "EUBX") {
    const wager = Math.max(0, Number(wagerAmount) || 0);
    const normalized = String(coin || "EUBX").toUpperCase();
    const rate = (state.cashback + state.rakeback) / 100;
    const reward = Number((wager * rate).toFixed(4));
    return { coin: normalized, amount: reward };
  }

  function applyCasinoAndRewardBonus(detail = {}) {
    const rawAmount = Number(detail.amount ?? detail.wager ?? detail.reward ?? 0);
    if (rawAmount <= 0) return null;

    const requestedCoin = String(detail.coin || detail.currency || "EUBX").toUpperCase();
    const targetCoins = ["EUBX", "STR"].includes(requestedCoin) ? [requestedCoin] : ["EUBX", "STR"];
    const bonusRate = Math.max(0.01, (state.cashback + state.rakeback) / 100);
    const bonusAmount = Number(Math.max(0.01, rawAmount * bonusRate).toFixed(4));

    targetCoins.forEach((c) => credit(c, bonusAmount));
    return { coins: targetCoins, amount: bonusAmount };
  }

  /* ========================================================================
     06. CLAIM VALIDATION & WALLET CREDIT (BX, XBC, EUBX, STR)
  ======================================================================== */

  function canClaim(type) {
    const last = state.lastClaim[type] || 0;
    const now = Date.now();

    const intervals = {
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000
    };

    return now - last >= (intervals[type] || 24 * 60 * 60 * 1000);
  }

  function recordClaim(type) {
    state.lastClaim[type] = Date.now();
    save();
  }

  function credit(coin, amount) {
    const value = Number(amount) || 0;
    const symbol = String(coin || "").toUpperCase();
    if (value <= 0 || !symbol) return false;

    const wallet = window.WALLET || window.BX_STATE?.wallet || null;
    if (!wallet) {
      console.warn("[VIP] Wallet not available yet; queued in VIP history:", value, symbol);
      return true;
    }

    try {
      if (typeof wallet.credit === "function") {
        wallet.credit(symbol, value);
      } else if (typeof wallet.addBalance === "function") {
        wallet.addBalance(symbol, value);
      } else if (wallet.balances && typeof wallet.balances[symbol] === "number") {
        wallet.balances[symbol] += value;
      } else if (typeof wallet[symbol] === "number") {
        wallet[symbol] += value;
      } else {
        wallet[symbol] = (Number(wallet[symbol]) || 0) + value;
      }

      if (typeof wallet.render === "function") {
        wallet.render();
      }

      window.dispatchEvent(
        new CustomEvent("bx:vip-reward-claimed", {
          detail: { coin: symbol, amount: value, vip: getState() }
        })
      );
      return true;
    } catch (error) {
      console.warn("[VIP] Failed to credit:", error);
      return false;
    }
  }

  function claimReward(type, label, amounts, cooldownMsg) {
    if (!canClaim(type)) {
      if (window.BXNotifications) {
        window.BXNotifications.warning(`${label} reward`, cooldownMsg);
      }
      return false;
    }

    const bxAmount = Number(amounts.bx || 0);
    const xbcAmount = Number(amounts.xbc || 0);
    const eubxAmount = Number(amounts.eubx || 0);
    const strAmount = Number(amounts.str || 0);

    credit("BX", bxAmount);
    credit("XBC", xbcAmount);
    credit("EUBX", eubxAmount);
    credit("STR", strAmount);

    recordClaim(type);
    state.totalRewards++;

    history.unshift({
      id: uuid(),
      type: label,
      bx: bxAmount,
      xbc: xbcAmount,
      eubx: eubxAmount,
      str: strAmount,
      time: Date.now()
    });

    if (window.BXNotifications) {
      window.BXNotifications.success(
        `${label} Reward Claimed`,
        `+${bxAmount} BX · +${xbcAmount} XBC · +${eubxAmount} EUBX · +${strAmount} STR`
      );
    }

    emit();
    return true;
  }

  function claimDaily() {
    return claimReward(
      "daily",
      "Daily",
      {
        bx: state.dailyBX,
        xbc: state.dailyXBC,
        eubx: state.dailyEUBX,
        str: state.dailySTR
      },
      "You can claim again tomorrow."
    );
  }

  function claimWeekly() {
    return claimReward(
      "weekly",
      "Weekly",
      {
        bx: state.weeklyBX,
        xbc: state.weeklyXBC,
        eubx: state.weeklyEUBX,
        str: state.weeklySTR
      },
      "You can claim again next week."
    );
  }

  function claimMonthly() {
    return claimReward(
      "monthly",
      "Monthly",
      {
        bx: state.monthlyBX,
        xbc: state.monthlyXBC,
        eubx: state.monthlyEUBX,
        str: state.monthlySTR
      },
      "You can claim again next month."
    );
  }

  /* ========================================================================
     07. EVENT & BUTTON BINDINGS
  ======================================================================== */

  function bindEvents() {
    window.addEventListener("bx:swap-complete", () => addXP(15));

    window.addEventListener("bx:mining-claim", (event) => {
      addXP(25);
      applyMiningVIPBoost(event.detail || {});
    });

    window.addEventListener("bx:casino-bet", (event) => {
      addXP(3);
      applyCasinoAndRewardBonus(event.detail || {});
    });

    window.addEventListener("bx:casino-win", (event) => {
      const detail = event.detail || {};
      const amount = Number(detail.amount) || 0;
      addXP(Math.max(1, Math.floor(amount / 10)));
      applyCasinoAndRewardBonus(detail);
    });

    window.addEventListener("bx:reward-claim", (event) => {
      const detail = event.detail || {};
      addXP(10);
      applyCasinoAndRewardBonus(detail);
    });

    window.addEventListener("bx:deposit-success", (event) => {
      const amount = Number(event.detail?.amount) || 0;
      addXP(Math.floor(amount / 5));
    });
  }

  function bindButtons() {
    document.addEventListener("click", (event) => {
      const target = event.target.closest("#vipClaimDaily, #vipClaimWeekly, #vipClaimMonthly");
      if (!target) return;

      event.preventDefault();
      if (target.id === "vipClaimDaily") claimDaily();
      else if (target.id === "vipClaimWeekly") claimWeekly();
      else if (target.id === "vipClaimMonthly") claimMonthly();
    });
  }

  /* ========================================================================
     08. UI UPDATE ACROSS PROFILE, CASINO, AIRDROP & REWARD
  ======================================================================== */

  function setTextByIds(ids, text) {
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    });
  }

  function updateUI() {
    setTextByIds(
      ["vipLevel", "profileVipLevel", "casinoVipLevel", "airdropVipLevel", "rewardVipLevel"],
      state.name
    );
    setTextByIds(
      ["vipXP", "profileVipXP", "casinoVipXP", "airdropVipXP", "rewardVipXP"],
      `${state.xp.toLocaleString()} XP`
    );
    setTextByIds(
      ["vipCashback", "profileVipCashback", "casinoVipCashback", "rewardVipCashback"],
      `${state.cashback}%`
    );
    setTextByIds(
      ["vipRakeback", "profileVipRakeback", "casinoVipRakeback", "rewardVipRakeback"],
      `${state.rakeback}%`
    );
    setTextByIds(
      ["vipMiningBoost", "profileVipMiningBoost", "airdropVipMiningBoost", "rewardVipMiningBoost"],
      `${state.miningBoost}x`
    );

    setTextByIds(
      ["miningVipBoost", "vipMiningEubxBonus"],
      `${state.miningBoost}x (+${state.miningDailyBonusEUBX} EUBX)`
    );
    setTextByIds(["vipMiningStrBonus"], `+${state.miningDailyBonusSTR} STR`);

    setTextByIds(
      ["casinoEubxReward", "rewardEubxDaily", "vipDailyEUBX"],
      `+${state.dailyEUBX} EUBX`
    );
    setTextByIds(
      ["casinoStrReward", "rewardStrDaily", "vipDailySTR"],
      `+${state.dailySTR} STR`
    );
    setTextByIds(["rewardEubxWeekly", "vipWeeklyEUBX"], `+${state.weeklyEUBX} EUBX`);
    setTextByIds(["rewardStrWeekly", "vipWeeklySTR"], `+${state.weeklySTR} STR`);
    setTextByIds(["rewardEubxMonthly", "vipMonthlyEUBX"], `+${state.monthlyEUBX} EUBX`);
    setTextByIds(["rewardStrMonthly", "vipMonthlySTR"], `+${state.monthlySTR} STR`);

    const current = LEVELS[state.level] || LEVELS[0];
    const start = current.xp;
    const end = state.nextXP;
    const value = end > start ? ((state.xp - start) / (end - start)) * 100 : 100;
    const clamped = `${Math.min(100, Math.max(0, value))}%`;

    [
      "vipProgress",
      "profileVipProgress",
      "casinoVipProgress",
      "airdropVipProgress",
      "rewardVipProgress"
    ].forEach((id) => {
      const progressEl = document.getElementById(id);
      if (progressEl) {
        progressEl.style.width = clamped;
      }
    });

    const dailyBtn = document.getElementById("vipClaimDaily");
    const weeklyBtn = document.getElementById("vipClaimWeekly");
    const monthlyBtn = document.getElementById("vipClaimMonthly");

    if (dailyBtn) dailyBtn.disabled = !canClaim("daily");
    if (weeklyBtn) weeklyBtn.disabled = !canClaim("weekly");
    if (monthlyBtn) monthlyBtn.disabled = !canClaim("monthly");
  }

  /* ========================================================================
     09. SUBSCRIPTION, STATE & MOCK
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  function getState() {
    return {
      ...state,
      history: [...history]
    };
  }

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    mockInterval = setInterval(() => {
      addXP(Math.floor(Math.random() * 5));
    }, 60000);
  }

  function stopMock() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  /* ========================================================================
     10. INITIALIZATION & EXPORTS
  ======================================================================== */

  function init() {
    if (initialized) {
      updateUI();
      return;
    }
    initialized = true;

    load();
    updateLevel();
    calculateRewards();
    bindEvents();
    bindButtons();
    startMock();
    emit();

    console.log("👑 BLOXIO VIP V7 READY");
  }

  return {
    init,
    addXP,
    setXP,
    getMiningYield,
    applyMiningVIPBoost,
    claimDaily,
    claimWeekly,
    claimMonthly,
    calculateCasinoReward,
    applyCasinoAndRewardBonus,
    updateUI,
    subscribe,
    getState,
    stopMock,
    levels: LEVELS
  };
})();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXVIP.init(), { once: true });
} else {
  BXVIP.init();
}
