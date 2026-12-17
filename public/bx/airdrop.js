/* =========================================================
   BLOXIO AIRDROP ENGINE — V2 (Refactored & Enhanced)
   File: /bx/airdrop.js
   ========================================================= */

"use strict";

/* ========================================================================
   01. HELPERS & SOCIAL CONFIG (/assets/icons)
   ======================================================================== */

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "bloxio_airdrop_tasks_v1";

const DEFAULT_SOCIAL_TASKS = [
  {
    id: "tg_group",
    name: "Telegram Group",
    iconKey: "tg",
    reward: 25,
    url: "https://t.me/yourgroup",
    done: false
  },
  {
    id: "wa_channel",
    name: "WhatsApp Channel",
    iconKey: "wa",
    reward: 25,
    url: "https://whatsapp.com/channel/yourchannel",
    done: false
  },
  {
    id: "fb_page",
    name: "Facebook Page",
    iconKey: "fb",
    reward: 25,
    url: "https://facebook.com/yourpage",
    done: false
  },
  {
    id: "x_page",
    name: "X Twitter",
    iconKey: "x",
    reward: 25,
    url: "https://x.com/yourhandle",
    done: false
  }
];

function showToast(message, type = "info") {
  if (window.BXNotifications) {
    if (type === "success") window.BXNotifications.success("Airdrop", message);
    else if (type === "error") window.BXNotifications.error("Airdrop", message);
    else if (type === "warning") window.BXNotifications.warning("Airdrop", message);
    else window.BXNotifications.info("Airdrop", message);
    return;
  }
  console.log(`[Airdrop] ${message}`);
}

async function safeFetch(url, options = {}) {
  try {
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.warn("[Airdrop] Fetch failed:", error);
    return null;
  }
}

function loadLocalTasksState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalTasksState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        claimed: AIRDROP.claimed,
        doneIds: AIRDROP.tasks.filter((t) => t.done).map((t) => t.id)
      })
    );
  } catch {}
}

/* ========================================================================
   02. STATE
   ======================================================================== */

const AIRDROP = {
  reward: 0,
  referrals: 0,
  refReward: 0,
  claimed: false,
  refCode: null,
  tasks: DEFAULT_SOCIAL_TASKS.map((t) => ({ ...t })),
  loading: false
};

/* ========================================================================
   03. LOAD DATA
   ======================================================================== */

async function loadAirdrop() {
  if (AIRDROP.loading) return;
  AIRDROP.loading = true;

  // تهيئة المهام فوراً من التخزين المحلي لضمان ظهور Task Center دائماً
  const local = loadLocalTasksState();
  if (local) {
    const doneSet = new Set(local.doneIds || []);
    AIRDROP.claimed = !!local.claimed;
    AIRDROP.tasks = DEFAULT_SOCIAL_TASKS.map((t) => ({
      ...t,
      done: doneSet.has(t.id)
    }));
    AIRDROP.reward = AIRDROP.claimed
      ? 0
      : AIRDROP.tasks.filter((t) => t.done).reduce((sum, t) => sum + Number(t.reward || 0), 0);
  }
  renderAirdrop();

  try {
    const res = await safeFetch("/airdrop/status");
    if (!res) {
      console.warn("[Airdrop] No data received from server; using active local tasks.");
      return;
    }

    AIRDROP.referrals = Number(res.referrals || 0);
    AIRDROP.refReward = Number(res.referralReward || 0);
    AIRDROP.refCode = res.refCode || null;

    if (Array.isArray(res.tasks) && res.tasks.length > 0) {
      AIRDROP.tasks = res.tasks.map((t, idx) => {
        const base = DEFAULT_SOCIAL_TASKS[idx % DEFAULT_SOCIAL_TASKS.length];
        return {
          ...base,
          ...t,
          iconKey: t.iconKey || base.iconKey
        };
      });
    }

    if (typeof res.claimed === "boolean") {
      AIRDROP.claimed = res.claimed;
    }

    if (typeof res.reward === "number") {
      AIRDROP.reward = res.reward;
    } else {
      AIRDROP.reward = AIRDROP.claimed
        ? 0
        : AIRDROP.tasks.filter((t) => t.done).reduce((sum, t) => sum + Number(t.reward || 0), 0);
    }

    saveLocalTasksState();
    renderAirdrop();
  } catch (error) {
    console.error("[Airdrop] Load failed:", error);
    showToast("Failed to load airdrop data.", "error");
  } finally {
    AIRDROP.loading = false;
  }
}

/* ========================================================================
   04. RENDER
   ======================================================================== */

function renderAirdrop() {
  const totalCount = AIRDROP.tasks.length;
  const doneCount = AIRDROP.tasks.filter((t) => t.done).length;
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  // Reward display
  const rewardEl = $("airdropReward");
  if (rewardEl) {
    rewardEl.innerText = `+${AIRDROP.reward.toFixed(2)} BX`;
  }

  // Task counter
  const counterEl = $("taskCounter");
  if (counterEl) {
    counterEl.innerText = `${doneCount}/${totalCount}`;
  }

  const progressTextEl = $("taskProgressText");
  if (progressTextEl) {
    progressTextEl.innerText = `${doneCount} / ${totalCount}`;
  }

  const progressFillEl = $("taskProgressFill");
  if (progressFillEl) {
    progressFillEl.style.width = `${percent}%`;
  }

  // Stats display
  const statsEl = $("airdrop-ref-stats");
  if (statsEl) {
    statsEl.innerText = `👥 ${AIRDROP.referrals} · 💰 ${AIRDROP.refReward} BX / ref`;
  }

  // Referral link
  const link = generateReferralLink();
  const linkEl = $("ref-link-airdrop");
  if (linkEl) {
    linkEl.value = link || "Login required";
  }

  // Tasks
  renderTasks();

  // Claim button
  const btn = $("claimAirdropBtn");
  if (!btn) return;

  if (AIRDROP.claimed) {
    btn.innerText = "Claimed";
    btn.disabled = true;
  } else if (AIRDROP.reward <= 0) {
    btn.innerText = "Complete tasks";
    btn.disabled = true;
  } else {
    btn.innerText = `Claim ${AIRDROP.reward.toFixed(2)} BX`;
    btn.disabled = false;
  }
}

/* ========================================================================
   05. TASKS
   ======================================================================== */

function renderTasks() {
  const box = $("airdropTasks");
  if (!box) return;

  box.innerHTML = "";

  AIRDROP.tasks.forEach((task) => {
    const row = document.createElement("div");
    const iconKey = escapeHTML(task.iconKey || "tg");
    row.className = `task${task.done ? " is-done" : ""}`;

    row.innerHTML = `
      <div class="task-left">
        <span class="task-icon-box" aria-hidden="true">
          <span class="task-svg-mask ${iconKey}"></span>
        </span>
        <div class="task-meta">
          <span>${escapeHTML(task.name)}</span>
          <small>+${escapeHTML(task.reward)} BX</small>
        </div>
      </div>
      <button type="button" ${task.done ? "disabled" : ""}>
        ${task.done ? "Done" : "Start"}
      </button>
    `;

    if (!task.done) {
      row.querySelector("button").onclick = () => completeTask(task);
    }

    box.appendChild(row);
  });
}

async function completeTask(task) {
  if (task.done) return;

  if (task.url) {
    window.open(task.url, "_blank", "noopener,noreferrer");
  }

  await safeFetch("/airdrop/task", {
    method: "POST",
    body: { task_id: task.id }
  });

  task.done = true;
  AIRDROP.reward = AIRDROP.tasks
    .filter((t) => t.done)
    .reduce((sum, t) => sum + Number(t.reward || 0), 0);

  saveLocalTasksState();
  renderAirdrop();
  showToast(`Task completed: +${task.reward} BX`, "success");
}

/* ========================================================================
   06. CLAIM AIRDROP
   ======================================================================== */

async function claimAirdrop() {
  if (AIRDROP.claimed || AIRDROP.reward <= 0) return;

  const rewardValue = AIRDROP.reward;
  const res = await safeFetch("/airdrop/claim", { method: "POST" });
  const claimedAmount = res && res.success ? Number(res.reward || rewardValue) : rewardValue;

  AIRDROP.claimed = true;

  // Sync wallet if available
  if (window.WALLET && typeof window.WALLET === "object") {
    if (typeof window.WALLET.BX === "number") {
      window.WALLET.BX += claimedAmount;
    }
    if (typeof window.WALLET.render === "function") {
      window.WALLET.render();
    }
  }

  showToast(`+${claimedAmount} BX claimed!`, "success");

  AIRDROP.reward = 0;
  saveLocalTasksState();
  renderAirdrop();
}

/* ========================================================================
   07. REFERRAL
   ======================================================================== */

function generateReferralLink() {
  if (!AIRDROP.refCode) return null;
  return `${location.origin}?ref=${AIRDROP.refCode}`;
}

function copyReferral() {
  const link = generateReferralLink();
  if (!link) {
    showToast("No referral link available.", "warning");
    return;
  }

  navigator.clipboard.writeText(link).then(() => {
    showToast("Referral link copied!", "success");
  }).catch(() => {
    showToast("Failed to copy link.", "error");
  });
}

/* ========================================================================
   08. UTILITIES
   ======================================================================== */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

/* ========================================================================
   09. EVENT BINDINGS
   ======================================================================== */

document.addEventListener("click", (event) => {
  if (event.target.id === "claimAirdropBtn") {
    claimAirdrop();
  }
  if (event.target.id === "copyRefBtn") {
    copyReferral();
  }
});

/* ========================================================================
   10. AUTO LOAD
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", loadAirdrop, { once: true });
} else {
  loadAirdrop();
}
