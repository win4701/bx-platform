/*=========================================================
FILE: public/bx/rewards.js
BLOXIO REWARDS ENGINE V6.0
Weekly & Monthly Cycle Claims Only (EUBX + STR + XBC)
=========================================================*/

window.BXRewards = (() => {
  const listeners = new Set();
  const history = [];
  let initialized = false;
  let resetTimerId = null;

  const STORAGE_KEY = "bx_rewards_v6";

  const COIN_ASSETS = {
    EUBX: {
      code: "EUBX",
      mark: "E",
      src: "/assets/images/coins/eubx.png"
    },
    STR: {
      code: "STR",
      mark: "S",
      src: "/assets/images/coins/str.png"
    },
    XBC: {
      code: "XBC",
      mark: "X",
      src: "/assets/images/coins/xbc.png"
    }
  };

  const REWARDS = {
    weekly: { eubx: 15, str: 120, xbc: 50 },
    monthly: { eubx: 60, str: 500, xbc: 250 }
  };

  const MISSIONS = [
    {
      id: "mission_four_day_cadence",
      title: "4-Day Weekly Cadence",
      economicNote: "Sustains multi-day weekly engagement across BLOXIO",
      reward: { eubx: 4, str: 35, xbc: 12 },
      cycle: "Weekly"
    },
    {
      id: "mission_active_flow",
      title: "Cycle Utility Mission",
      economicNote: "Rewards verified product usage during the cycle",
      reward: { eubx: 3, str: 25, xbc: 10 },
      cycle: "Weekly"
    },
    {
      id: "mission_weekly_sprint",
      title: "Weekly Competitive Sprint",
      economicNote: "Allocates structured XBC weight for weekly effort",
      reward: { eubx: 6, str: 45, xbc: 25 },
      cycle: "Weekly"
    },
    {
      id: "mission_monthly_milestone",
      title: "Monthly Cycle Milestone",
      economicNote: "Rewards consistent monthly participation across cycles",
      reward: { eubx: 18, str: 140, xbc: 75 },
      cycle: "Monthly"
    }
  ];

  const state = {
    weeklyClaimed: false,
    monthlyClaimed: false,
    completedMissions: [],

    totalEUBX: 0,
    totalSTR: 0,
    totalXBC: 0,
    missionsCompleted: 0,

    statusMessage: "Weekly & monthly reward pool active · Claim eligible cycle rewards or complete missions.",
    updatedAt: 0
  };

  function safeNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function uuid() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function formatAmount(value) {
    return safeNumber(value).toFixed(2);
  }

  function formatTime(timestamp) {
    if (!timestamp) return "—";
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
  }

  function formatBundle({ eubx = 0, str = 0, xbc = 0 }) {
    const parts = [];
    if (eubx) parts.push(`+${formatAmount(eubx)} EUBX`);
    if (str) parts.push(`+${formatAmount(str)} STR`);
    if (xbc) parts.push(`+${formatAmount(xbc)} XBC`);
    return parts.length ? parts.join(" · ") : "0.00";
  }

  function createCoinBadge(code, size = 22) {
    const meta = COIN_ASSETS[code] || { code, mark: String(code || "?").slice(0, 1), src: "" };
    const wrap = document.createElement("span");
    wrap.className = "reward-coin-badge";

    const fallback = document.createElement("i");
    fallback.textContent = meta.mark;

    if (meta.src) {
      const img = document.createElement("img");
      img.className = "reward-coin-img";
      img.src = meta.src;
      img.alt = meta.code;
      img.width = size;
      img.height = size;
      img.loading = "lazy";
      img.addEventListener("error", () => {
        img.replaceWith(fallback);
      }, { once: true });
      wrap.append(img);
    } else {
      wrap.append(fallback);
    }

    const label = document.createElement("span");
    label.textContent = meta.code;
    wrap.append(label);
    return wrap;
  }

  function mountCoinBadges() {
    document.querySelectorAll("[data-reward-coin]").forEach((container) => {
      const code = String(container.dataset.rewardCoin || "").toUpperCase();
      if (!COIN_ASSETS[code]) return;
      container.replaceChildren(createCoinBadge(code, 22));
    });
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        weeklyClaimed: state.weeklyClaimed,
        monthlyClaimed: state.monthlyClaimed,
        completedMissions: state.completedMissions,
        totalEUBX: state.totalEUBX,
        totalSTR: state.totalSTR,
        totalXBC: state.totalXBC,
        missionsCompleted: state.missionsCompleted,
        history: history.slice(0, 50)
      }));
    } catch (_) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;

      state.weeklyClaimed = Boolean(data.weeklyClaimed);
      state.monthlyClaimed = Boolean(data.monthlyClaimed);
      state.completedMissions = Array.isArray(data.completedMissions)
        ? data.completedMissions.map(String)
        : [];
      state.totalEUBX = safeNumber(data.totalEUBX);
      state.totalSTR = safeNumber(data.totalSTR);
      state.totalXBC = safeNumber(data.totalXBC);
      state.missionsCompleted = safeNumber(data.missionsCompleted);

      if (Array.isArray(data.history)) {
        history.splice(0, history.length, ...data.history.slice(0, 50));
      }
    } catch (_) {}
  }

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach((callback) => {
      try {
        callback(getState());
      } catch (error) {
        console.error("REWARDS_ENGINE", error);
      }
    });
    updateUI();
    save();
  }

  function reward({ eubx = 0, str = 0, xbc = 0, type = "Reward", category = "Weekly" } = {}) {
    const bundle = {
      eubx: safeNumber(eubx),
      str: safeNumber(str),
      xbc: safeNumber(xbc)
    };

    if (window.Wallet && typeof window.Wallet.credit === "function") {
      if (bundle.eubx) window.Wallet.credit("EUBX", bundle.eubx);
      if (bundle.str) window.Wallet.credit("STR", bundle.str);
      if (bundle.xbc) window.Wallet.credit("XBC", bundle.xbc);
    }

    state.totalEUBX += bundle.eubx;
    state.totalSTR += bundle.str;
    state.totalXBC += bundle.xbc;

    history.unshift({
      id: uuid(),
      reward: type,
      type: category,
      ...bundle,
      status: "Claimed",
      time: Date.now()
    });

    if (history.length > 50) history.length = 50;
    state.statusMessage = `${type} claimed: ${formatBundle(bundle)}.`;
    emit();
  }

  function claimWeekly() {
    if (state.weeklyClaimed) {
      state.statusMessage = "Weekly reward already claimed for this week.";
      updateUI();
      return false;
    }

    state.weeklyClaimed = true;

    reward({
      ...REWARDS.weekly,
      type: "Weekly Pool Reward",
      category: "Weekly"
    });
    return true;
  }

  function claimMonthly() {
    if (state.monthlyClaimed) {
      state.statusMessage = "Monthly reward already claimed for this month.";
      updateUI();
      return false;
    }

    state.monthlyClaimed = true;

    reward({
      ...REWARDS.monthly,
      type: "Monthly Season Reward",
      category: "Monthly"
    });
    return true;
  }

  function missionReward(name, { eubx = 0, str = 0, xbc = 0 } = {}, category = "Weekly") {
    state.missionsCompleted += 1;
    reward({
      eubx,
      str,
      xbc,
      type: name,
      category
    });
  }

  function claimMissionById(missionId) {
    const mission = MISSIONS.find((item) => item.id === missionId);
    if (!mission) return false;

    const alreadyDone = state.completedMissions.includes(mission.id);
    if (alreadyDone) {
      state.statusMessage = `"${mission.title}" is already claimed for the current cycle.`;
      updateUI();
      return false;
    }

    state.completedMissions.push(mission.id);
    missionReward(mission.title, mission.reward, mission.cycle);
    return true;
  }

  function bindEvents() {
    window.addEventListener("bx:mining-claim", () => {
      missionReward("Mining Mission", { eubx: 0.5, str: 10, xbc: 2 }, "Weekly");
    });

    window.addEventListener("bx:casino-win", () => {
      missionReward("Casino Mission", { eubx: 1, str: 15, xbc: 3 }, "Weekly");
    });

    window.addEventListener("bx:swap-complete", () => {
      missionReward("Swap Mission", { eubx: 0.5, str: 10, xbc: 1 }, "Weekly");
    });

    window.addEventListener("bx:referral-success", () => {
      missionReward("Referral Mission", { eubx: 10, str: 80, xbc: 50 }, "Monthly");
    });

    window.addEventListener("bx:vip-upgrade", () => {
      missionReward("VIP Mission", { eubx: 8, str: 60, xbc: 40 }, "Monthly");
    });
  }

  function startResetTimers() {
    if (resetTimerId) clearInterval(resetTimerId);

    resetTimerId = setInterval(() => {
      const now = new Date();
      let changed = false;

      if (now.getDay() === 1 && now.getHours() === 0 && now.getMinutes() === 0) {
        if (state.weeklyClaimed) {
          state.weeklyClaimed = false;
          changed = true;
        }
        const weeklyIds = MISSIONS.filter((m) => m.cycle === "Weekly").map((m) => m.id);
        const filtered = state.completedMissions.filter((id) => !weeklyIds.includes(id));
        if (filtered.length !== state.completedMissions.length) {
          state.completedMissions = filtered;
          changed = true;
        }
      }

      if (now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() === 0) {
        if (state.monthlyClaimed) {
          state.monthlyClaimed = false;
          changed = true;
        }
        state.completedMissions = [];
        changed = true;
      }

      if (changed) {
        state.statusMessage = "New reward cycle unlocked.";
        emit();
      }
    }, 60000);
  }

  function renderMissions() {
    const container = document.getElementById("rewardMissionsList");
    if (!container) return;

    container.replaceChildren();

    MISSIONS.forEach((mission) => {
      const isCompleted = state.completedMissions.includes(mission.id);

      const card = document.createElement("article");
      card.className = "reward-mission-card";

      const content = document.createElement("div");

      const top = document.createElement("div");
      top.className = "reward-mission-head";

      const title = document.createElement("strong");
      title.textContent = mission.title;

      const cycleTag = document.createElement("span");
      cycleTag.className = "reward-mission-tag";
      cycleTag.textContent = mission.cycle;

      top.append(title, cycleTag);

      const desc = document.createElement("p");
      desc.className = "reward-mission-desc";
      desc.textContent = mission.economicNote;

      const payout = document.createElement("div");
      payout.className = "reward-mission-payout";
      payout.textContent = formatBundle(mission.reward);

      content.append(top, desc, payout);

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = isCompleted ? "reward-btn secondary" : "reward-btn primary";
      actionBtn.disabled = isCompleted;
      actionBtn.textContent = isCompleted ? "Completed" : "Claim Mission";
      actionBtn.addEventListener("click", () => claimMissionById(mission.id));

      card.append(content, actionBtn);
      container.append(card);
    });
  }

  function renderHistory() {
    const tbody = document.getElementById("rewardHistoryBody");
    const countNode = document.getElementById("rewardHistoryCount");

    if (countNode) {
      countNode.textContent = `${history.length} ${history.length === 1 ? "Record" : "Records"}`;
    }

    if (!tbody) return;
    tbody.replaceChildren();

    if (!history.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;

      const empty = document.createElement("div");
      empty.className = "reward-empty";

      const icon = document.createElement("span");
      icon.className = "reward-empty-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "✧";

      empty.append(icon, document.createTextNode("No reward records available."));
      td.append(empty);
      tr.append(td);
      tbody.append(tr);
      return;
    }

    history.forEach((entry) => {
      const tr = document.createElement("tr");

      const tdReward = document.createElement("td");
      tdReward.textContent = entry.reward || "Reward";

      const tdType = document.createElement("td");
      tdType.textContent = entry.type || "Weekly";

      const tdDate = document.createElement("td");
      tdDate.textContent = formatTime(entry.time);

      const tdAmount = document.createElement("td");
      tdAmount.textContent = formatBundle(entry);

      const tdStatus = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "reward-status-badge";
      badge.textContent = entry.status || "Claimed";
      tdStatus.append(badge);

      tr.append(tdReward, tdType, tdDate, tdAmount, tdStatus);
      tbody.append(tr);
    });
  }

  function updateUI() {
    const missionsCountNode = document.getElementById("rewardMissionsCount");
    const eubxNode = document.getElementById("rewardEUBX");
    const strNode = document.getElementById("rewardSTR");
    const xbcNode = document.getElementById("rewardXBC");
    const missionsNode = document.getElementById("rewardMissions");
    const statusNode = document.getElementById("rewardLiveStatus");

    if (missionsCountNode) missionsCountNode.textContent = String(state.missionsCompleted);
    if (eubxNode) eubxNode.textContent = formatAmount(state.totalEUBX);
    if (strNode) strNode.textContent = formatAmount(state.totalSTR);
    if (xbcNode) xbcNode.textContent = formatAmount(state.totalXBC);
    if (missionsNode) missionsNode.textContent = String(state.missionsCompleted);
    if (statusNode) statusNode.textContent = state.statusMessage;

    const weeklyBtn = document.getElementById("rewardClaimWeekly");
    const monthlyBtn = document.getElementById("rewardClaimMonthly");

    if (weeklyBtn) {
      weeklyBtn.disabled = state.weeklyClaimed;
      weeklyBtn.textContent = state.weeklyClaimed ? "Weekly Claimed" : "Claim Weekly";
    }
    if (monthlyBtn) {
      monthlyBtn.disabled = state.monthlyClaimed;
      monthlyBtn.textContent = state.monthlyClaimed ? "Monthly Claimed" : "Claim Monthly";
    }

    renderMissions();
    renderHistory();
  }

  function bindButtons() {
    document.getElementById("rewardClaimWeekly")?.addEventListener("click", claimWeekly);
    document.getElementById("rewardClaimMonthly")?.addEventListener("click", claimMonthly);
  }

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => listeners.delete(callback);
  }

  function getState() {
    return {
      ...state,
      completedMissions: [...state.completedMissions],
      history: [...history]
    };
  }

  function init() {
    if (initialized) return;
    initialized = true;

    load();
    mountCoinBadges();
    bindButtons();
    bindEvents();
    startResetTimers();
    emit();
  }

  return {
    init,
    claimWeekly,
    claimMonthly,
    claimMissionById,
    missionReward,
    subscribe,
    getState
  };
})();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => window.BXRewards.init(), { once: true });
} else {
  window.BXRewards.init();
}
