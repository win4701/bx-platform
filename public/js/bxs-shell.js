(() => {
  if (window.__BXS_SHELL_READY__) return;
  window.__BXS_SHELL_READY__ = true;

  const LENS_SVG =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#022C32" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>' +
    "</svg>";

  function normalizeHeader() {
    const header = document.querySelector("header, .bxs-header");
    if (!header) return;

    const brand =
      header.querySelector(".bxs-brand") ||
      header.querySelector("a[href='/index.html'], a[href='/'], a[href='./']");
    if (!brand) return;

    const imgs = [...brand.querySelectorAll("img")];
    const logo = imgs[0] || document.createElement("img");
    if (!imgs[0]) {
      logo.src = "/assets/icons/logo.png";
      logo.alt = "BxScan";
      brand.prepend(logo);
    }
    imgs.slice(1).forEach((el) => el.remove());

    brand.querySelectorAll("svg, .bxs-brand__text-svg, .bxs-brand__text, .bxs-brand-label-100").forEach((el) => el.remove());
    [...brand.childNodes].forEach((n) => {
      if (n.nodeType === 3) n.remove();
    });

    const label = document.createElement("span");
    label.className = "bxs-brand-text";
    label.textContent = "BxScan";
    brand.appendChild(label);

    header.querySelectorAll(".bxs-header-metrics, [data-hdr-gas], .bxs-unified-banner__cta, .bxs-pinned-banner__cta").forEach((el) => el.remove());

    // إبقاء بانر واحد فقط في الأعلى وإزالة المكرر
    const banners = [...document.querySelectorAll(".bxs-unified-banner, .bxs-banner-full, .bxs-pinned-banner, .bxs-banner-fix")];
    banners.slice(1).forEach((el) => el.remove());
    document.querySelectorAll(".bxs-service-photo-banner").forEach((el) => el.remove());
    const mainBanner = banners[0];
    if (mainBanner && header.parentNode) {
      header.insertAdjacentElement("afterend", mainBanner);
      mainBanner.querySelectorAll("a, button").forEach((el) => {
        if (/^(bxs mainnet|explorer|charts)$/i.test((el.textContent || "").trim())) el.remove();
      });
    }

    // قفل عدسة البحث
    document.querySelectorAll("button[aria-label='Search'], .bxs-search-bar button, .search-box button").forEach((btn) => {
      if (btn.closest("header") && !btn.closest("form, .bxs-search-bar, .search-box")) return;
      btn.setAttribute("aria-label", "Search");
      btn.innerHTML = LENS_SVG;
    });
  }

  function wireStandaloneDetailRoutes() {
    // 1) Produced Blocks -> صفحة مستقلة لكل كتلة
    document.querySelectorAll("a, button, div, li").forEach((el) => {
      if (el.dataset.bxsBlockRoute === "1") return;
      const text = (el.textContent || "").trim();
      const match = text.match(/\b(45\d{6,})\b/);
      if (!match) return;
      const row = el.closest("[data-block], .row, .item, .list-row, tr, a, button") || el;
      if (row.closest("header, nav")) return;
      row.dataset.bxsBlockRoute = "1";
      row.style.cursor = "pointer";
      row.addEventListener("click", (e) => {
        if (e.target.closest("a[href*='block.html']")) return;
        e.preventDefault();
        location.href = `/bx-explorer/block.html?height=${encodeURIComponent(match[1])}`;
      });
    });

    // 2) Top Delegators -> صفحة مستقلة لكل مفوّض
    document.querySelectorAll("a, button, div, li").forEach((el) => {
      if (el.dataset.bxsDelegatorRoute === "1") return;
      const text = (el.textContent || "").trim();
      const match = text.match(/\b(bx[a-z0-9]{3,}(?:\.\.\.[a-z0-9]{3,}|[a-z0-9]{10,}))\b/i);
      if (!match) return;
      const row = el.closest("[data-delegator], .row, .item, .list-row, tr, a, button") || el;
      if (row.closest("header, nav")) return;
      row.dataset.bxsDelegatorRoute = "1";
      row.style.cursor = "pointer";
      row.addEventListener("click", (e) => {
        if (e.target.closest("a[href*='delegator.html']")) return;
        e.preventDefault();
        location.href = `/bx-validator/delegator.html?address=${encodeURIComponent(match[1])}`;
      });
    });
  }

  function run() {
    normalizeHeader();
    wireStandaloneDetailRoutes();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }

function applyHorizontalTextLogo() {
  const header = document.querySelector("header, .bxs-header");
  if (!header) return;
  const brand = header.querySelector(".bxs-brand") || header.querySelector("a[href='/index.html'], a[href='/'], a[href='./']");
  if (!brand) return;

  const imgs = [...brand.querySelectorAll("img")];
  const mark = imgs[0];
  if (mark) mark.classList.add("bxs-logo-mark");

  // إزالة أي شارة Sc القديمة أو نص مكرر
  brand.querySelectorAll("svg, .bxs-brand__text-svg, .bxs-brand-label-100").forEach((el) => el.remove());

  let textLogo = brand.querySelector(".bxs-text-logo");
  if (!textLogo) {
    textLogo = document.createElement("span");
    textLogo.className = "bxs-text-logo";
    textLogo.textContent = "BxScan";
    brand.appendChild(textLogo);
  }

  // إذا وُجد ملف text.png صالح نعرضه أفقياً طولياً، وإلا نُبقي النص الأفقي النظيف
  const probe = new Image();
  probe.onload = () => {
    const imgEl = document.createElement("img");
    imgEl.src = "/assets/icons/text.png";
    imgEl.alt = "BxScan";
    imgEl.className = "bxs-text-logo bxs-text-logo-img";
    textLogo.replaceWith(imgEl);
  };
  probe.src = "/assets/icons/text.png";
}

const _prevReady = document.readyState;
if (_prevReady === "loading") { document.addEventListener("DOMContentLoaded", applyHorizontalTextLogo, { once: true }); } else { applyHorizontalTextLogo(); }
})();
