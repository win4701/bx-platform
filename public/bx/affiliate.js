/* =========================================================
   BLOXIO AFFILIATE ENGINE — V1 (EUBX = 1 EUR + Active Referral & Tiers)
   File: /bx/affiliate.js
   ========================================================= */

"use strict";

/* ========================================================================
   01. HELPERS & AFFILIATE TIERS (1 EUBX = 1 EUR)
   ======================================================================== */

const AFF_$ = (id) => document.getElementById(id);
const AFFILIATE_STORAGE_KEY = "bloxio_affiliate_state_v1";
const AFFILIATE_CURRENCY = "EUBX";
const AFFILIATE_EUR_RATE = 1;

const AFFILIATE_TIERS = [
  { name: "Starter", minReferrals: 0, commissionRate: 0.10, bonusPerRef: 5 },
  { name: "Bronze", minReferrals: 5, commissionRate: 0.15, bonusPerRef: 10 },
  { name: "Silver", minReferrals: 15, commissionRate: 0.20, bonusPerRef: 15 },
  { name: "Gold", minReferrals: 35, commissionRate: 0.25, bonusPerRef: 25 },
  { name: "VIP Partner", minReferrals: 75, commissionRate: 0.35, bonusPerRef: 40 }
];

function affNotify(message, type = "info") {
  if (window.BXNotifications) {
    if (type === "success") window.BXNotifications.success("Affiliate", message);
    else if (type === "error") window.BXNotifications.error("Affiliate", message);
    else if (type === "warning") window.BXNotifications.warning("Affiliate", message);
    else window.BXNotifications.info("Affiliate", message);
    return;
  }
  console.log(`[Affiliate] ${message}`);
}

function affPlaySound(id) {
  const el = AFF_$(id);
  if (el && typeof el.play === "function") {
    el.currentTime = 0;
    el.play().catch(() => {});
  }
}

async function affFetch(url, options = {}) {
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

function getAffiliateTier(referralsCount) {
  const count = Math.max(0, Number(referralsCount || 0));
  let current = AFFILIATE_TIERS[0];
  for (const tier of AFFILIATE_TIERS) {
    if (count >= tier.minReferrals) {
      current = tier;
    }
  }
  return current;
}

function resolveAffiliateCode() {
  if (window.AIRDROP && window.AIRDROP.refCode) {
    return String(window.AIRDROP.refCode).trim();
  }
  const user = window.BX_AUTH?.user || window.BX_STATE?.user || window.CURRENT_USER || null;
  if (user && (user.refCode || user.referral_code || user.id || user.uid)) {
    return String(user.refCode || user.referral_code || user.id || user.uid).trim();
  }
  try {
    const saved = JSON.parse(localStorage.getItem(AFFILIATE_STORAGE_KEY) || "null");
    if (saved && saved.refCode) return String(saved.refCode).trim();
  } catch {}
  return null;
}

function buildAffiliateLink(code) {
  if (!code) return null;
  try {
    const url = new URL(window.location.origin + "/index.html");
    url.searchParams.set("ref", code);
    url.searchParams.set("aff", code);
    return url.toString();
  } catch {
    return `${window.location.origin}?ref=${encodeURIComponent(code)}`;
  }
}

function captureIncomingReferralCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const incoming = params.get("ref") || params.get("aff");
    if (incoming) {
      localStorage.setItem("bloxio_referred_by", incoming.trim());
    }
  } catch {}
}

/* ========================================================================
   02. STATE
   ======================================================================== */

const AFFILIATE = {
  referrals: 0,
  commission: 0,
  tier: "Starter",
  refCode: null,
  link: "",
  loading: false
};

function saveAffiliateState() {
  try {
    localStorage.setItem(
      AFFILIATE_STORAGE_KEY,
      JSON.stringify({
        referrals: AFFILIATE.referrals,
        commission: AFFILIATE.commission,
        tier: AFFILIATE.tier,
        refCode: AFFILIATE.refCode
      })
    );
  } catch {}
}

function loadAffiliateLocalState() {
  try {
    const raw = localStorage.getItem(AFFILIATE_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved) return;
    AFFILIATE.referrals = Number(saved.referrals || 0);
    AFFILIATE.commission = Number(saved.commission || 0);
    AFFILIATE.refCode = saved.refCode || null;
    AFFILIATE.tier = getAffiliateTier(AFFILIATE.referrals).name;
  } catch {}
}

/* ========================================================================
   03. LOAD & SYNC AFFILIATE DATA
   ======================================================================== */

async function loadAffiliate() {
  if (AFFILIATE.loading) return;
  AFFILIATE.loading = true;

  captureIncomingReferralCode();
  loadAffiliateLocalState();

  if (window.AIRDROP) {
    if (Number(window.AIRDROP.referrals || 0) > AFFILIATE.referrals) {
      AFFILIATE.referrals = Number(window.AIRDROP.referrals);
    }
    if (Number(window.AIRDROP.refReward || 0) > AFFILIATE.commission) {
      AFFILIATE.commission = Number(window.AIRDROP.refReward);
    }
    if (window.AIRDROP.refCode) {
      AFFILIATE.refCode = window.AIRDROP.refCode;
    }
  }

  const tierObj = getAffiliateTier(AFFILIATE.referrals);
  AFFILIATE.tier = tierObj.name;
  AFFILIATE.refCode = AFFILIATE.refCode || resolveAffiliateCode();
  AFFILIATE.link = buildAffiliateLink(AFFILIATE.refCode) || "Login required";

  renderAffiliate();

  try {
    const endpoints = ["/affiliate/status", "/airdrop/status"];
    for (const ep of endpoints) {
      const res = await affFetch(ep);
      if (res) {
        const refs = Number(res.referrals ?? res.affiliateReferrals ?? AFFILIATE.referrals);
        const comm = Number(
          res.commission ?? res.affiliateCommission ?? res.referralReward ?? AFFILIATE.commission
        );
        const code = res.refCode || res.affiliateCode || res.code || AFFILIATE.refCode;

        AFFILIATE.referrals = Number.isFinite(refs) ? refs : AFFILIATE.referrals;
        AFFILIATE.commission = Number.isFinite(comm) ? comm : AFFILIATE.commission;
        AFFILIATE.refCode = code || resolveAffiliateCode();
        AFFILIATE.tier = res.tier || getAffiliateTier(AFFILIATE.referrals).name;
        AFFILIATE.link = buildAffiliateLink(AFFILIATE.refCode) || "Login required";

        saveAffiliateState();
        renderAffiliate();
        break;
      }
    }
  } finally {
    AFFILIATE.loading = false;
  }
}

/* ========================================================================
   04. RENDER AFFILIATE UI
   ======================================================================== */

function renderAffiliate() {
  const refsEl = AFF_$("affiliateReferrals");
  if (refsEl) {
    refsEl.innerText = String(AFFILIATE.referrals);
  }

  const commEl = AFF_$("affiliateCommission");
  if (commEl) {
    const eurValue = (AFFILIATE.commission * AFFILIATE_EUR_RATE).toFixed(2);
    commEl.innerText = `${AFFILIATE.commission.toFixed(2)} ${AFFILIATE_CURRENCY} (€${eurValue})`;
  }

  const tierEl = AFF_$("affiliateTier");
  if (tierEl) {
    tierEl.innerText = AFFILIATE.tier || getAffiliateTier(AFFILIATE.referrals).name;
  }

  const linkEl = AFF_$("affiliateLink");
  if (linkEl) {
    AFFILIATE.link = buildAffiliateLink(AFFILIATE.refCode || resolveAffiliateCode()) || "Login required";
    linkEl.value = AFFILIATE.link;
  }

  // مزامنة كرت Referral Engine إن وجد في نفس الصفحة
  const mainRefInput = AFF_$("ref-link-airdrop");
  if (mainRefInput && (!mainRefInput.value || mainRefInput.value === "Login required") && AFFILIATE.refCode) {
    mainRefInput.value = buildAffiliateLink(AFFILIATE.refCode);
  }
  const mainRefCount = AFF_$("refCount");
  if (mainRefCount) {
    mainRefCount.innerText = String(AFFILIATE.referrals);
  }
  const mainEarned = AFF_$("earnedBX");
  if (mainEarned) {
    mainEarned.innerText = `${AFFILIATE.commission.toFixed(2)} ${AFFILIATE_CURRENCY}`;
  }
  const mainRank = AFF_$("refRank");
  if (mainRank) {
    mainRank.innerText = AFFILIATE.tier;
  }
}

/* ========================================================================
   05. ACTIONS (COPY LINK & REFRESH)
   ======================================================================== */

async function copyAffiliateLink() {
  affPlaySound("snd-click");

  const code = AFFILIATE.refCode || resolveAffiliateCode();
  const link = buildAffiliateLink(code);

  if (!link) {
    affNotify("Affiliate link requires an active account or referral code.", "warning");
    return;
  }

  AFFILIATE.refCode = code;
  AFFILIATE.link = link;
  saveAffiliateState();
  renderAffiliate();

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(link);
    } else {
      const input = AFF_$("affiliateLink");
      if (input) {
        input.focus();
        input.select();
        document.execCommand("copy");
      }
    }
    affPlaySound("snd-success");
    affNotify("Affiliate link copied!", "success");
  } catch {
    affNotify("Unable to copy affiliate link automatically.", "error");
  }
}

window.BX_AFFILIATE = {
  state: AFFILIATE,
  refresh: loadAffiliate,
  copy: copyAffiliateLink
};

/* ========================================================================
   06. EVENT BINDINGS & AUTO INIT
   ======================================================================== */

document.addEventListener("click", (event) => {
  const target = event.target.closest("#copyAffiliateLink");
  if (target) {
    event.preventDefault();
    copyAffiliateLink();
  }
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", loadAffiliate, { once: true });
} else {
  loadAffiliate();
}
