(() => {
  const SVG_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const svg = (paths) => `<svg ${SVG_ATTRS}>${paths}</svg>`;

  const ICONS = {
    bx: svg('<path d="M12 2 4 6.5v11L12 22l8-4.5v-11L12 2z"/><path d="M9.5 9h4a2 2 0 0 1 0 4h-4V9zm0 4h4.5a2 2 0 0 1 0 4H9.5v-4z"/>'),
    bridge: svg('<path d="M4 17h16"/><path d="M4 17c2-6 14-6 16 0"/><path d="M8 13v4"/><path d="M12 12v5"/><path d="M16 13v4"/>'),
    transfer: svg('<path d="M7 7h11l-3-3"/><path d="M17 17H6l3 3"/>'),
    consensus: svg('<polygon points="12 3 21 12 12 21 3 12 12 3"/><circle cx="12" cy="12" r="2.5"/>'),
    bank: svg('<path d="M3 10h18"/><path d="M5 10v8"/><path d="M9 10v8"/><path d="M15 10v8"/><path d="M19 10v8"/><path d="M2 20h20"/><path d="M12 3 2 8h20L12 3z"/>'),
    gas: svg('<path d="M4 20V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14"/><path d="M3 20h13"/><path d="M15 10h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5l-2-2"/>'),
    explorer: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>'),
    wallet: svg('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/>'),
    validator: svg('<path d="M12 3 4 6.5v5.5c0 5 3.4 9.3 8 10.5 4.6-1.2 8-5.5 8-10.5V6.5L12 3z"/><path d="m9 12 2 2 4-4"/>'),
    chain: svg('<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="8.5" y="14" width="7" height="6" rx="1.5"/><path d="M10 7.5h4M12 11v3"/>'),
    governance: svg('<path d="M12 4v16"/><path d="M6 8h12"/><path d="m6 8-2.5 6h5L6 8zm12 0-2.5 6h5L18 8z"/><path d="M8 20h8"/>'),
    block: svg('<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/>'),
    tx: svg('<path d="M4 8h13"/><path d="m14 5 3 3-3 3"/><path d="M20 16H7"/><path d="m10 13-3 3 3 3"/>'),
    shield: svg('<path d="M12 3 5 6v6c0 4.5 3 8.2 7 9.5 4-1.3 7-5 7-9.5V6l-7-3z"/>'),
    reward: svg('<rect x="3" y="10" width="18" height="10" rx="2"/><path d="M12 10v10"/><path d="M3 14h18"/><path d="M12 10c-1.5-2.5-4.5-2.5-4.5 0s3 0 4.5 0zm0 0c1.5-2.5 4.5-2.5 4.5 0s-3 0-4.5 0z"/>'),
    doc: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>'),
    deploy: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>'),
    id: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="12" r="2"/><path d="M13.5 10h4.5M13.5 14h3"/>')
  };

  function resolveIcon(rawText, contextText) {
    const t = `${rawText || ""} ${contextText || ""}`.toLowerCase();
    if (t.includes("explorer") || rawText === "Ex") return ICONS.explorer;
    if (t.includes("wallet") || t.includes("balance") || rawText === "Wl" || rawText === "A1" || rawText === "A2" || rawText === "A3") return ICONS.wallet;
    if (t.includes("validator") || t.includes("stake") || rawText === "Vd" || rawText === "V" || rawText === "V1" || rawText === "V2" || rawText === "V3") return ICONS.validator;
    if (t.includes("chain") || t.includes("checkpoint") || rawText === "Ch" || rawText === "CP") return ICONS.chain;
    if (t.includes("bridge") || t.includes("adapter") || rawText === "Br" || rawText === "LP") return ICONS.bridge;
    if (t.includes("governance") || t.includes("proposal") || rawText === "Gv" || rawText === "DAO" || rawText === "P1" || rawText === "P2" || rawText === "P3") return ICONS.governance;
    if (t.includes("gas") || rawText.includes("⛽")) return ICONS.gas;
    if (t.includes("wexb") || t.includes("treasury") || rawText.includes("🏦") || rawText === "Tr") return ICONS.bank;
    if (t.includes("consensus") || t.includes("module") || rawText.includes("◈")) return ICONS.consensus;
    if (t.includes("reward") || rawText.includes("🎁")) return ICONS.reward;
    if (t.includes("security") || rawText.includes("🔐")) return ICONS.shield;
    if (t.includes("block") || rawText === "Bk") return ICONS.block;
    if (t.includes("transaction") || t.includes("transfer") || rawText === "Tx" || rawText.includes("⇄")) return ICONS.tx;
    if (t.includes("deploy") || rawText === "Dp" || rawText === "R1" || rawText === "R2" || rawText === "R3" || rawText === "En") return ICONS.deploy;
    if (t.includes("identity") || t.includes("did") || rawText === "ID" || rawText === "D1" || rawText === "D2" || rawText === "D3" || rawText === "Cr") return ICONS.id;
    if (t.includes("doc") || t.includes("api") || t.includes("sdk") || rawText === "Doc" || rawText === "G1" || rawText === "G2" || rawText === "G3" || rawText === "GET" || rawText === "POST") return ICONS.doc;
    return ICONS.bx;
  }

  function applyIcons() {
    document.querySelectorAll(".icon-box").forEach((box) => {
      if (box.querySelector("svg")) return;
      const raw = (box.textContent || "").trim();
      const parent = box.closest(".card, .list-row");
      const ctx = parent ? parent.textContent : "";
      box.innerHTML = resolveIcon(raw, ctx);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyIcons);
  } else {
    applyIcons();
  }
})();

window.BXS_TOKENS = {
  url(symbol) {
    const s = String(symbol || "bx").toLowerCase().replace(/[^a-z0-9]/g, "");
    const map = { bx: "bx", btc: "btc", bitcoin: "btc", eth: "eth", ethereum: "eth", usdt: "usdt", tether: "usdt", bnb: "bnb", wexb: "wexb" };
    return "/assets/tokens/" + (map[s] || "bx") + ".svg";
  }
};
