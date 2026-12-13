/* =========================================================
   BLOXIO AIRDROP ENGINE — V2 (Refactored & Enhanced)
   File: /bx/airdrop.js
   ========================================================= */

"use strict";

/* ========================================================================
   01. HELPERS
   ======================================================================== */

const $ = (id) => document.getElementById(id);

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

/* ========================================================================
   02. STATE
   ======================================================================== */

const AIRDROP = {
  reward: 0,
  referrals: 0,
  refReward: 0,
  claimed: false,
  refCode: null,
  tasks: [],
  loading: false
};

/* ========================================================================
   03. LOAD DATA
   ======================================================================== */

async function loadAirdrop() {
  if (AIRDROP.loading) return;
  AIRDROP.loading = true;

  try {
    const res = await safeFetch("/airdrop/status");
    if (!res) {
      console.warn("[Airdrop] No data received from server.");
      return;
    }

    AIRDROP.reward = Number(res.reward || 0);
    AIRDROP.referrals = Number(res.referrals || 0);
    AIRDROP.refReward = Number(res.referralReward || 0);
    AIRDROP.claimed = !!res.claimed;
    AIRDROP.refCode = res.refCode || null;
    AIRDROP.tasks = res.tasks || [];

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
  // Reward display
  const rewardEl = $("airdropReward");
  if (rewardEl) {
    rewardEl.innerText = `+${AIRDROP.reward.toFixed(2)} BX`;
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
    row.className = "task";

    row.innerHTML = `
      <div class="task-left">
        <span>${escapeHTML(task.name)}</span>
        <small>+${escapeHTML(task.reward)} BX</small>
      </div>
      <button ${task.done ? "disabled" : ""}>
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
  const res = await safeFetch("/airdrop/task", {
    method: "POST",
    body: { task_id: task.id }
  });

  if (!res) {
    showToast("Task completion failed.", "error");
    return;
  }

  task.done = true;
  AIRDROP.reward += task.reward;

  renderAirdrop();
  showToast(`Task completed: +${task.reward} BX`, "success");
}

/* ========================================================================
   06. CLAIM AIRDROP
   ======================================================================== */

async function claimAirdrop() {
  const res = await safeFetch("/airdrop/claim", { method: "POST" });

  if (!res || !res.success) {
    showToast("Claim failed. Please try again.", "error");
    return;
  }

  AIRDROP.claimed = true;

  // Sync wallet if available
  if (window.WALLET && typeof window.WALLET === "object") {
    if (typeof window.WALLET.BX === "number") {
      window.WALLET.BX += res.reward;
    }
    if (typeof window.WALLET.render === "function") {
      window.WALLET.render();
    }
  }

  showToast(`+${res.reward} BX claimed!`, "success");

  AIRDROP.reward = 0;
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
