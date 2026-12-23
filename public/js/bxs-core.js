
(() => {
  if (window.__BXS_AUDIT_POLISH_V1__) return;
  window.__BXS_AUDIT_POLISH_V1__ = true;

  const TEXT_FIXES = [
    ["والإجماع BX Chain لوحة تحكم شبكة", "لوحة تحكم شبكة BX Chain والإجماع"],
    [".مباشرة", "مباشرة."],
    ["Navigate across Explorer, Wallet, Validator, Bridge, and Governance with consistent layout proportions.", "Explorer, Wallet, Validator, Bridge, and Governance."]
  ];

  function polishDom() {
    const errBanner = [...document.querySelectorAll("*")].find((el) =>
      el.children.length === 0 && /HTTPs*404|انقطع الاتصال/i.test(el.textContent || "")
    );
    const hasNetError = Boolean(errBanner);

    document.querySelectorAll(".bxs-unified-banner__live, .bxs-pinned-banner__live, .bxs-banner-fix__live, .bxs-gc-live-pill").forEach((pill) => {
      if (hasNetError) {
        pill.textContent = "Offline / 404";
        pill.classList.add("is-offline");
      } else {
        pill.classList.remove("is-offline");
      }
    });

    // إزالة شارات Cached المضللة عند وجود خطأ شبكة
    if (hasNetError) {
      document.querySelectorAll("*").forEach((el) => {
        if (el.children.length === 0 && el.textContent.trim() === "Cached") {
          el.textContent = "Stale";
        }
      });
    }

    // إزالة الأيقونات الزائدة المتداخلة داخل عناوين الأقسام وبطاقة Consensus
    document.querySelectorAll("h1, h2, h3, .bxs-section-title").forEach((h) => {
      const svgs = [...h.querySelectorAll("svg, img")];
      if (svgs.length > 1) svgs.slice(1).forEach((s) => s.remove());
    });

    // تصحيح الصياغات المكسورة
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      let val = node.nodeValue || "";
      for (const [from, to] of TEXT_FIXES) {
        if (val.includes(from)) val = val.split(from).join(to);
      }
      node.nodeValue = val;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", polishDom, { once: true });
  } else {
    polishDom();
  }
  setTimeout(polishDom, 800);
})();
