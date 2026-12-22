(() => {
  const V = "20261222-brand-reset100";

  function resetBrandHeader(root = document) {
    const header = root.querySelector("header, .bxs-header");
    if (!header) return;

    const brand =
      header.querySelector(".bxs-brand") ||
      header.querySelector("a[href='/index.html'], a[href='/'], a[href='./']");
    if (!brand) return;

    // إزالة أي نص أو SVG مقصوص داخل العلامة وإعادة بنائه بوضوح 100%
    brand.querySelectorAll(".bxs-brand__text-svg, .bxs-brand__text, span").forEach((el) => {
      if (!el.querySelector("img")) el.remove();
    });

    let img = brand.querySelector("img");
    if (!img) {
      img = document.createElement("img");
      img.src = `/assets/icons/logo.png?v=${V}`;
      img.alt = "BxScan";
      brand.prepend(img);
    }

    const label = document.createElement("span");
    label.className = "bxs-brand-label-100";
    label.textContent = "BxScan";
    brand.appendChild(label);

    // التأكد من عدم تضييق شريط الهيدر على حساب اسم العلامة
    const bar = header.querySelector(".bxs-header__bar") || header;
    bar.style.minWidth = "0";
    brand.style.flex = "0 0 auto";
    brand.style.minWidth = "max-content";
  }

  function boot() {
    resetBrandHeader(document);
    const obs = new MutationObserver(() => resetBrandHeader(document));
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(() => resetBrandHeader(document), 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
