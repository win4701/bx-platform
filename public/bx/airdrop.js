/* =========================================================
   BLOXIO AIRDROP ENGINE — V3 (Social SVG Icons & Missions)
   File: /bx/airdrop.js
   ========================================================= */

"use strict";

/* ========================================================================
   01. HELPERS & SOCIAL CONFIG (/assets/icons)
   ======================================================================== */

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "bloxio_airdrop_social_v3";

const DEFAULT_SOCIAL_TASKS = [
  {
    id: "join_telegram",
    name: "Telegram Group",
    iconClass: "icon-tg",
    reward: 25,
    url: "https://t.me/yourgroup",
    done: false
  },
  {
    id: "join_whatsapp",
    name: "WhatsApp Channel",
    iconClass: "icon-wa",
    reward: 25,
    url: "https://whatsapp.com/channel/yourchannel",
    done: false
  },
  {
    id: "like_facebook",
    name: "Facebook Page",
    iconClass: "icon-fb",
    reward: 25,
    url: "https://facebook.com/yourpage",
    done: false
  },
  {
    id: "follow_x",
    name: "X Twitter",
    iconClass: "icon-x",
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

function playSound(id) {
  const el = $(id);
  if (el && typeof el.play === "function") {
    el.currentTime = 0;
    el.play().catch(() => {});
  }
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
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalState() {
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

  const saved = loadLocalState();
  if (saved) {
    const doneSet = new Set(saved.doneIds || []);
    AIRDROP.claimed = !!saved.claimed;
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
    if (res) {
      AIRDROP.referrals = Number(res.referrals ?? AIRDROP.referrals);
      AIRDROP.refReward = Number(res.referralReward ?? AIRDROP.refReward);
      AIRDROP.refCode = res.refCode || AIRDROP.refCode;
      if (typeof res.claimed === "boolean") AIRDROP.claimed = res.claimed;
      if (Array.isArray(res.tasks) && res.tasks.length > 0) {
        AIRDROP.tasks = res.tasks.map((t, i) => {
          const base = DEFAULT_SOCIAL_TASKS[i % DEFAULT_SOCIAL_TASKS.length];
          return {
            ...base,
            ...t,
            iconClass: t.iconClass || base.iconClass
          };
        });
      }
      if (typeof res.reward === "number") AIRDROP.reward = res.reward;
      saveLocalState();
      renderAirdrop();
    }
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

  const rewardEl = $("airdropReward");
  if (rewardEl) {
    rewardEl.innerText = `+${AIRDROP.reward.toFixed(2)} BX`;
  }

  const counterEl = $("taskCounter");
  if (counterEl) {
    counterEl.innerText = `${doneCount}/${totalCount}`;
  }

  const progressTextEl = $("taskProgressText");
  if (progressTextEl) {
    progressTextEl.innerText = `${doneCount} / ${totalCount} Completed`;
  }

  const progressFillEl = $("taskProgressFill");
  if (progressFillEl) {
    progressFillEl.style.width = `${percent}%`;
  }

  const statsEl = $("airdrop-ref-stats");
  if (statsEl) {
    statsEl.innerText = AIRDROP.claimed
      ? "Claimed"
      : doneCount === totalCount && totalCount > 0
      ? "Ready to Claim"
      : `${doneCount}/${totalCount} Active`;
  }

  const link = generateReferralLink();
  const linkEl = $("ref-link-airdrop");
  if (linkEl) {
    linkEl.value = link || "Login required";
  }

  renderTasks();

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
   05. TASKS (SOCIAL MEDIA BUTTONS WITH /assets/icons SVG)
   ======================================================================== */

function renderTasks() {
  const box = $("airdropTasks");
  if (!box) return;

  box.innerHTML = "";

  AIRDROP.tasks.forEach((task) => {
    const row = document.createElement("div");
    const iconClass = escapeHTML(task.iconClass || "icon-tg");
    row.className = `task${task.done ? " is-done" : ""}`;

    row.innerHTML = `
      <div class="task-left">
        <span class="task-icon-badge" aria-hidden="true">
          <span class="task-icon-mask ${iconClass}"></span>
        </span>
        <div class="task-meta">
          <span>${escapeHTML(task.name)}</span>
          <small>+${escapeHTML(task.reward)} BX</small>
        </div>
      </div>
      <button type="button" class="task-btn" ${task.done ? "disabled" : ""}>
        ${task.done ? "Done" : "Start"}
      </button>
    `;

    if (!task.done) {
      row.querySelector("button").addEventListener("click", () => completeTask(task));
    }

    box.appendChild(row);
  });
}

async function completeTask(task) {
  if (task.done) return;

  playSound("snd-click");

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

  saveLocalState();
  renderAirdrop();
  playSound("snd-success");
  showToast(`Task completed: +${task.reward} BX`, "success");
}

/* ========================================================================
   06. CLAIM AIRDROP
   ======================================================================== */

async function claimAirdrop() {
  if (AIRDROP.claimed || AIRDROP.reward <= 0) return;

  playSound("snd-click");
  const rewardValue = AIRDROP.reward;
  const res = await safeFetch("/airdrop/claim", { method: "POST" });
  const finalReward = res && res.success ? Number(res.reward || rewardValue) : rewardValue;

  AIRDROP.claimed = true;
  AIRDROP.reward = 0;

  if (window.WALLET && typeof window.WALLET === "object") {
    if (typeof window.WALLET.BX === "number") {
      window.WALLET.BX += finalReward;
    }
    if (typeof window.WALLET.render === "function") {
      window.WALLET.render();
    }
  }

  saveLocalState();
  playSound("snd-success");
  showToast(`+${finalReward.toFixed(2)} BX claimed!`, "success");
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
