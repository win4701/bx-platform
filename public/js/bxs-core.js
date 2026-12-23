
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

(() => {
    window.__BXS_SUPPRESS_404_CARD__ = true;
    const purge = () => {
      document.querySelectorAll(".bxs-unified-banner__live, .bxs-pinned-banner__live, .bxs-banner-fix__live").forEach((n) => n.remove());
      [...document.querySelectorAll("div, section")].forEach((el) => {
        if (el.id === "bxs-hero-banner" || el.closest(".bxs-hero-banner, .bxs-drawer")) return;
        const t = (el.textContent || "").trim();
        if ((t.includes("HTTP 404") || t.includes("انقطع الاتصال بالخدمة")) && t.length < 180) {
          el.remove();
        }
      });
    };
    const obs = new MutationObserver(purge);
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => obs.disconnect(), 12000);
    purge();
  })();

(() => {
  window.__BXS_SUPPRESS_404_CARD__ = true;

  const is404Text = (t) => /HTTPs*404|انقطع الاتصال بالخدمة/i.test(t);

  function purgePortalArtifacts() {
    document
      .querySelectorAll(
        ".bxs-unified-banner__live, .bxs-pinned-banner__live, .bxs-banner-fix__live, .bxs-error-card, .bxs-http-error, .bxs-offline-banner, [data-bxs-error-card], [data-bxs-404-card]"
      )
      .forEach((el) => el.remove());

    const candidates = [...document.querySelectorAll("section, article, aside, div")];
    for (const el of candidates) {
      if (!el.isConnected) continue;
      if (el.id === "bxs-hero-banner" || el.closest("#bxs-hero-banner, header, .bxs-header, .bxs-drawer")) continue;
      const text = (el.textContent || "").trim();
      if (!is404Text(text)) continue;

      // استهداف أصغر حاوية بطاقة تضم النص وزر التحديث فقط
      const hasSearch = el.querySelector('input[type="search"], input[placeholder*="Search"], input[placeholder*="ابحث"]');
      const hasModules = /CORE MODULES|BRIDGE ADAPTERS|CONSENSUS/i.test(text);
      if (hasSearch || hasModules) continue;

      const card = el.closest(".card, .bxs-card, .panel, [class*='error'], [class*='alert'], [class*='status']") || el;
      if (card && card !== document.body && card !== document.documentElement) {
        card.remove();
      }
    }

    // إزالة العنوان المكرر المطابق للـ banner إذا ظهر مباشرة فوق البحث
    const hero = document.getElementById("bxs-hero-banner");
    if (hero) {
      const heroTitle = "BXS Network & BxScan Unified Portal";
      document.querySelectorAll("h1, h2, .bxs-portal-title").forEach((h) => {
        if (h.closest("#bxs-hero-banner")) return;
        if ((h.textContent || "").trim() === heroTitle) {
          h.remove();
        }
      });
    }
  }

  const obs = new MutationObserver(purgePortalArtifacts);
  obs.observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", purgePortalArtifacts, { once: true });
  } else {
    purgePortalArtifacts();
  }
  [150, 600, 1500, 3500].forEach((ms) => setTimeout(purgePortalArtifacts, ms));
})();
