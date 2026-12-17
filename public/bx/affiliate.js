"use strict";

/* ========================================================================
   01. HELPERS & SOCIAL CONFIG
   ======================================================================== */

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "bloxio_airdrop_state_v3";

const DEFAULT_SOCIAL_TASKS = [
  {
    id: "join_telegram",
    name: "Join Telegram Group",
    platform: "tg",
    reward: 1.5,
    url: "https://t.me/yourgroup",
    done: false
  },
  {
    id: "join_whatsapp",
    name: "Join WhatsApp Channel",
    platform: "wa",
    reward: 1.5,
    url: "https://whatsapp.com/channel/yourchannel",
    done: false
  },
  {
    id: "like_facebook",
    name: "Like Facebook Page",
    platform: "fb",
    reward: 2,
    url: "https://facebook.com/yourpage",
    done: false
  },
  {
    id: "follow_x",
    name: "Follow X (Twitter)",
    platform: "x",
    reward: 2,
    url: "https://x.com/yourhandle",
    done: false
  }
];

const SOCIAL_ICONS = {
  tg: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`,
  wa: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.031 0C5.385 0 0 5.385 0 12.031c0 2.118.554 4.185 1.605 6.008L0 24l6.135-1.608a11.98 11.98 0 0 0 5.896 1.545h.005c6.645 0 12.03-5.385 12.03-12.031C24.066 5.385 18.681 0 12.031 0zm0 21.845h-.004a9.92 9.92 0 0 1-5.06-1.387l-.363-.215-3.765.987 1.005-3.668-.236-.376a9.89 9.89 0 0 1-1.519-5.285c0-5.469 4.45-9.918 9.924-9.918 2.65 0 5.141 1.033 7.014 2.908a9.86 9.86 0 0 1 2.904 7.016c0 5.47-4.45 9.938-9.9 9.938zm5.442-7.434c-.298-.149-1.763-.87-2.036-.97-.273-.1-.472-.149-.67.149-.199.298-.77.97-.944 1.168-.174.199-.348.224-.646.075-.298-.149-1.258-.464-2.397-1.479-.886-.79-1.484-1.766-1.658-2.064-.174-.298-.018-.459.13-.607.134-.133.298-.348.447-.522.149-.174.199-.298.298-.497.1-.199.05-.373-.025-.522-.075-.149-.67-1.615-.919-2.212-.242-.581-.488-.502-.67-.511l-.571-.01c-.199 0-.522.075-.795.373-.273.298-1.043 1.02-1.043 2.486 0 1.466 1.068 2.883 1.217 3.082.149.199 2.101 3.208 5.09 4.499.711.307 1.266.491 1.699.628.714.227 1.363.195 1.877.118.573-.085 1.763-.721 2.012-1.417.248-.696.248-1.293.174-1.417-.075-.124-.273-.199-.571-.348z"/></svg>`,
  fb: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>`,
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`
};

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

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      reward: AIRDROP.reward,
      claimed: AIRDROP.claimed,
      doneIds: AIRDROP.tasks.filter((t) => t.done).map((t) => t.id)
    }));
  } catch {}
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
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

  // استرجاع الحالة المحلية فوراً حتى تعمل الأزرار دائماً
  const saved = loadLocalState();
  if (saved) {
    AIRDROP.claimed = !!saved.claimed;
    const doneSet = new Set(saved.doneIds || []);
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
        AIRDROP.tasks = res.tasks.map((t, i) => ({
          ...DEFAULT_SOCIAL_TASKS[i % DEFAULT_SOCIAL_TASKS.length],
          ...t
        }));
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
  const totalTasks = AIRDROP.tasks.length;
  const doneCount = AIRDROP.tasks.filter((t) => t.done).length;
  const percent = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  // Reward display
  const rewardEl = $("airdropReward");
  if (rewardEl) {
    rewardEl.innerText = `+${AIRDROP.reward.toFixed(2)} BX`;
  }

  // Task counter
  const counterEl = $("taskCounter");
  if (counterEl) {
    counterEl.innerText = `${doneCount}/${totalTasks}`;
  }

  // Task progress bar
  const progressText = $("taskProgressText");
  if (progressText) {
    progressText.innerText = `${doneCount} / ${totalTasks} Completed`;
  }
  const progressFill = $("taskProgressFill");
  if (progressFill) {
    progressFill.style.width = `${percent}%`;
  }

  // Stats display
  const statsEl = $("airdrop-ref-stats");
  if (statsEl) {
    statsEl.innerText = AIRDROP.claimed
      ? "Claimed"
      : doneCount === totalTasks && totalTasks > 0
      ? "Ready to Claim"
      : `${doneCount}/${totalTasks} Active`;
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
   05. TASKS (SOCIAL MEDIA BUTTONS)
   ======================================================================== */

function renderTasks() {
  const box = $("airdropTasks");
  if (!box) return;

  box.innerHTML = "";

  AIRDROP.tasks.forEach((task) => {
    const row = document.createElement("div");
    const platform = task.platform || "tg";
    row.className = `task${task.done ? " is-done" : ""}`;

    row.innerHTML = `
      <div class="task-left">
        <span class="task-icon ${escapeHTML(platform)}">${SOCIAL_ICONS[platform] || ""}</span>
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

  // فتح رابط المنصة في نافذة جديدة
  if (task.url) {
    window.open(task.url, "_blank", "noopener,noreferrer");
  }

  // إرسال للخادم إن توفر
  await safeFetch("/airdrop/task", {
    method: "POST",
    body: { task_id: task.id }
  });

  // تحديث الحالة واحتساب المهمة والمكافأة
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
  const rewardToClaim = AIRDROP.reward;

  const res = await safeFetch("/airdrop/claim", { method: "POST" });
  const finalReward = res && res.success ? Number(res.reward || rewardToClaim) : rewardToClaim;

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
