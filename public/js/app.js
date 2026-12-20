const MODULES = [
  { id: "bx-chain", cat: "core", path: "./bx-chain/chain.html", ar: { title: "الشبكة والإجماع", desc: "الكتل، المعاملات، الذاكرة المؤقتة (mempool)، المدققين، ونقاط التفتيش." }, en: { title: "Chain & Consensus", desc: "Blocks, transactions, mempool, validators, checkpoints, and chain state." } },
  { id: "bx-bridge", cat: "interop", path: "./bx-bridge/bridge.html", ar: { title: "الجسر العابر للسلاسل", desc: "إدارة التحويلات بين أكثر من 20 شبكة باستخدام إثباتات Merkle والمحولات." }, en: { title: "Cross-Chain Bridge", desc: "Multi-chain routing across 20+ adapters with Merkle proof verification." } },
  { id: "bx-explorer", cat: "core", path: "./bx-explorer/explorer.html", ar: { title: "مستكشف الكتل", desc: "متابعة الكتل والمعاملات والمحافظ والمدققين والإحصاءات الحية للشبكة." }, en: { title: "Block Explorer", desc: "Live tracking for blocks, transactions, wallets, validators, and network stats." } },
  { id: "bx-governance", cat: "finance", path: "./bx-governance/governance.html", ar: { title: "الحوكمة والخزينة", desc: "إدارة المقترحات، التصويت، التفويض، النصاب القانوني، وأصول الخزينة." }, en: { title: "Governance & Treasury", desc: "Proposals, voting, delegation, quorum rules, and treasury assets." } },
  { id: "bx-launchpad", cat: "finance", path: "./bx-launchpad/launchpad.html", ar: { title: "منصة الإطلاق والاستثمار", desc: "الجولات، التخصيص، القائمة البيضاء، وجداول الاستحقاق (vesting)." }, en: { title: "Launchpad & Allocation", desc: "Token sales, investor whitelists, allocations, and vesting schedules." } },
  { id: "bx-identity", cat: "security", path: "./bx-identity/identity.html", ar: { title: "الهوية الرقمية (DID)", desc: "المعرفات اللامركزية، الشهادات، الصلاحيات، وملفات المستخدمين." }, en: { title: "Identity (DID)", desc: "Decentralized identifiers, credentials, permissions, and profiles." } },
  { id: "bx-admin", cat: "ops", path: "./bx-admin/index.html", ar: { title: "لوحة الإدارة والمراقبة", desc: "إدارة الإيداعات والسحوبات والتحويلات والتدقيق وإجراءات الطوارئ." }, en: { title: "Admin Command Center", desc: "Deposits, withdrawals, transfers, audit trails, and emergency controls." } },
  { id: "bx-deploy", cat: "ops", path: "./bx-deploy/deploy.html", ar: { title: "أدوات النشر والبنية", desc: "البيئات، العُقد، النسخ الاحتياطي، والتكامل مع Docker وK8s وAWS وGCP." }, en: { title: "Deploy & Infrastructure", desc: "Environments, nodes, backups, Docker, Kubernetes, AWS, and GCP." } },
  { id: "bx-docs", cat: "ops", path: "./bx-docs/docs.html", ar: { title: "مركز التوثيق", desc: "الأدلة التقنية، الإصدارات، ومواصفات واجهات برمجة التطبيقات (API)." }, en: { title: "Documentation Hub", desc: "Technical guides, releases, and API specifications." } }
];

const ADAPTERS = [
  "BXS", "Bitcoin", "Ethereum", "Solana", "Polygon", "Arbitrum", "Optimism",
  "Base", "Avalanche", "BNB Chain", "Cosmos", "NEAR", "Aptos", "Sui",
  "TON", "Tron", "Ripple", "Stellar", "Litecoin", "Dogecoin", "Dash"
];

const I18N = {
  ar: {
    dir: "rtl",
    langBtn: "EN",
    statusReady: "النظام جاهز",
    statusLive: "الخادم متصل (OK)",
    navModules: "الوحدات",
    navAdapters: "الجسور",
    navWexb: "WEXB",
    navFunding: "التمويل",
    eyebrow: "البنية التحتية الموحدة — BXS Network Ecosystem",
    heroTitle: "منصة BXS: شبكة بلوكشين، جسور متعددة السلاسل، وتسويات مالية مؤسسية",
    heroDesc: "واجهة تشغيلية موحدة تعكس كل وحدات مستودع bxs-network-: الشبكة والإجماع، 21 محول جسر، الحوكمة، الإطلاق، الهوية الرقمية، ومحرك WEXB للمدفوعات والامتثال.",
    ctaModules: "استعراض الوحدات",
    ctaFunding: "بوابة المستثمرين",
    consoleTitle: "ملخص البنية الفعلية",
    kpi1: "محول جسر عابر للسلاسل",
    kpi2: "وحدات واجهة وتشغيل متكاملة",
    kpi3: "معيار رسائل مصرفية WEXB",
    kpi4: "تجاوب كامل مع الهاتف وiPad",
    modTitle: "وحدات النظام الفعلية",
    modDesc: "تصفّح وافتح كل وحدة مباشرة من مستودع bxs-network-.",
    filterAll: "الكل",
    filterCore: "الأساس",
    filterInterop: "العبور",
    filterFinance: "المالية",
    filterSecurity: "الهوية",
    filterOps: "الإدارة والنشر",
    openModule: "فتح الواجهة ←",
    adaptersTitle: "محولات الجسر العابر للسلاسل (bx-bridge/adapters)",
    adaptersDesc: "القائمة الفعلية للشبكات المدعومة داخل المستودع.",
    searchPlaceholder: "ابحث عن شبكة... (مثال: Solana, TON)",
    wexbTitle: "محرك المدفوعات والتسويات والامتثال (WEXB)",
    wexbDesc: "طبقة مالية مؤسسية متكاملة داخل المستودع لإدارة السيولة والامتثال والتسويات.",
    fundingTitle: "بوابة المستثمرين وطلب التمويل",
    fundingDesc: "توزيع استخدام التمويل ونموذج طلب التواصل المرتبط بـ /api/funding-requests.",
    allocTitle: "تخصيص التمويل (Use of Funds)",
    formTitle: "نموذج طلب التمويل",
    lblName: "الاسم الكامل",
    lblEmail: "البريد الإلكتروني المهني",
    lblOrg: "الصندوق / المؤسسة",
    lblTicket: "حجم التذكرة المتوقع",
    lblNotes: "ملاحظات إضافية",
    submitBtn: "إرسال طلب التمويل"
  },
  en: {
    dir: "ltr",
    langBtn: "AR",
    statusReady: "System Ready",
    statusLive: "API Live (OK)",
    navModules: "Modules",
    navAdapters: "Adapters",
    navWexb: "WEXB",
    navFunding: "Funding",
    eyebrow: "Unified Infrastructure — BXS Network Ecosystem",
    heroTitle: "BXS Platform: Blockchain, Cross-Chain Bridge & Institutional Settlement",
    heroDesc: "A unified command interface reflecting the actual bxs-network- architecture: Chain & Consensus, 21 bridge adapters, Governance, Launchpad, DID Identity, and WEXB payments engine.",
    ctaModules: "Explore Modules",
    ctaFunding: "Investor Portal",
    consoleTitle: "Actual Architecture Snapshot",
    kpi1: "Cross-chain bridge adapters",
    kpi2: "Integrated platform modules",
    kpi3: "Banking message standard",
    kpi4: "Desktop / iPad / Mobile ready",
    modTitle: "Core Ecosystem Modules",
    modDesc: "Browse and launch every module directly from bxs-network-.",
    filterAll: "All",
    filterCore: "Core",
    filterInterop: "Interop",
    filterFinance: "Finance",
    filterSecurity: "Identity",
    filterOps: "Ops & Docs",
    openModule: "Open Interface →",
    adaptersTitle: "Bridge Network Adapters (bx-bridge/adapters)",
    adaptersDesc: "Actual list of supported networks inside the repository.",
    searchPlaceholder: "Search network... (e.g. Solana, TON)",
    wexbTitle: "WEXB Settlement & Compliance Engine",
    wexbDesc: "Embedded institutional financial layer for liquidity, compliance, and clearing.",
    fundingTitle: "Investor & Funding Portal",
    fundingDesc: "Current use-of-funds allocation and intake form wired to /api/funding-requests.",
    allocTitle: "Use of Funds",
    formTitle: "Funding Request Form",
    lblName: "Full Name",
    lblEmail: "Work Email",
    lblOrg: "Fund / Organization",
    lblTicket: "Expected Ticket Size",
    lblNotes: "Additional Notes",
    submitBtn: "Submit Funding Request"
  }
};

let lang = "ar";
let activeCat = "all";
let adapterQuery = "";

function renderModules() {
  const grid = document.getElementById("modulesGrid");
  const t = I18N[lang];
  const filtered = activeCat === "all" ? MODULES : MODULES.filter((m) => m.cat === activeCat);
  grid.innerHTML = filtered.map((m) => `
    <article class="module-card">
      <div>
        <div class="module-meta">
          <span class="tag">${m.id}</span>
          <span class="cat-badge">${m.cat.toUpperCase()}</span>
        </div>
        <h3>${m[lang].title}</h3>
        <p>${m[lang].desc}</p>
      </div>
      <a class="module-link" href="${m.path}">${t.openModule}</a>
    </article>
  `).join("");
}

function renderAdapters() {
  const box = document.getElementById("adaptersGrid");
  const q = adapterQuery.trim().toLowerCase();
  const list = ADAPTERS.filter((a) => a.toLowerCase().includes(q));
  box.innerHTML = list.map((name) => `<span class="chip ${name === "BXS" ? "accent" : ""}">${name}</span>`).join("");
}

function applyLang() {
  const t = I18N[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = t.dir;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (t[key]) el.textContent = t[key];
  });
  const search = document.getElementById("adapterSearch");
  if (search) search.placeholder = t.searchPlaceholder;
  document.getElementById("langToggle").textContent = t.langBtn;
  renderModules();
}

document.getElementById("langToggle").addEventListener("click", () => {
  lang = lang === "ar" ? "en" : "ar";
  applyLang();
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeCat = btn.dataset.cat;
    renderModules();
  });
});

document.getElementById("adapterSearch").addEventListener("input", (e) => {
  adapterQuery = e.target.value;
  renderAdapters();
});

// Check /health if backend is mounted on same origin
(async () => {
  try {
    const res = await fetch("/health");
    if (!res.ok) return;
    document.getElementById("statusText").textContent = I18N[lang].statusLive;
  } catch (_) {}
})();

// Funding form submit
const form = document.getElementById("fundingForm");
const msg = document.getElementById("formMsg");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.style.display = "block";
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    const res = await fetch("/api/funding-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error();
    msg.textContent = lang === "ar" ? "تم استلام طلبك بنجاح." : "Your request has been received.";
    form.reset();
  } catch (_) {
    msg.textContent = lang === "ar"
      ? "تعذر الإرسال حالياً. تحقق من تفعيل POST /api/funding-requests وCORS."
      : "Submission failed. Verify POST /api/funding-requests and CORS settings.";
  }
});

applyLang();
renderAdapters();
