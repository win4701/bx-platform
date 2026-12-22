(() => {
  if (window.__BXS_SHELL_V3__) return;
  window.__BXS_SHELL_V3__ = true;

  const V = Date.now().toString(36);

  function ensureHeaderAndControls() {
    let header = document.querySelector("header, .bxs-header");
    if (!header) {
      header = document.createElement("header");
      header.className = "bxs-header";
      document.body.prepend(header);
    }
    header.classList.add("bxs-header", "bxs-header--bloxio-fit");

    let bar = header.querySelector(".bxs-header__bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "bxs-header__bar";
      header.prepend(bar);
    }

    // العلامة التجارية: أيقونة + text.png فقط (حذف أي نص أو SVG مكرر)
    let brand = bar.querySelector(".bxs-brand");
    if (!brand) {
      brand = document.createElement("a");
      brand.href = "/index.html";
      brand.className = "bxs-brand bxs-brand--side";
      bar.prepend(brand);
    }
    brand.href = "/index.html";

    const existingImgs = [...brand.querySelectorAll("img")];
    const mark = existingImgs[0] || document.createElement("img");
    mark.src = "/assets/icons/logo.png";
    mark.alt = "BxScan";
    mark.className = "bxs-logo-mark";

    const textImg = document.createElement("img");
    textImg.src = "/assets/icons/text.png?v=" + V;
    textImg.alt = "BxScan";
    textImg.className = "bxs-text-logo bxs-text-logo-img";
    textImg.onerror = () => textImg.remove();

    brand.replaceChildren(mark, textImg);

    // روابط تنقل سريعة للخدمات النصية (block / wallet Overview)
    let nav = bar.querySelector(".bxs-header-nav");
    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "bxs-header-nav";
      nav.innerHTML = `
        <a href="/bx-explorer/block.html?view=overview" data-svc="block">Block Overview</a>
        <a href="/bx-wallet/wallet.html?view=transfer" data-svc="wallet">Wallet Transfer</a>
      `;
      bar.append(nav);
    }

    // إرجاع أزرار التحكم اليمنى (القائمة، اللغة، Login)
    let actions = bar.querySelector(".bxs-header-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "bxs-header-actions";

      const menuBtn = document.createElement("button");
      menuBtn.type = "button";
      menuBtn.className = "bxs-menu-btn";
      menuBtn.setAttribute("aria-label", "Menu");
      menuBtn.textContent = "☰";

      const langBtn = document.createElement("button");
      langBtn.type = "button";
      langBtn.className = "bxs-lang-btn";
      langBtn.textContent = (document.documentElement.lang || "ar").toUpperCase() === "AR" ? "EN" : "AR";
      langBtn.addEventListener("click", () => {
        const next = document.documentElement.dir === "rtl" ? "ltr" : "rtl";
        document.documentElement.dir = next;
        document.documentElement.lang = next === "rtl" ? "ar" : "en";
        langBtn.textContent = next === "rtl" ? "EN" : "AR";
      });

      const loginLink = document.createElement("a");
      loginLink.href = "/auth.html";
      loginLink.className = "bxs-login-btn";
      loginLink.textContent = "Login";

      actions.append(menuBtn, langBtn, loginLink);
      bar.append(actions);
    }

    // القائمة الجانبية (Drawer) مع block و wallet
    let backdrop = document.querySelector(".bxs-drawer-backdrop");
    let drawer = document.querySelector(".bxs-drawer");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.className = "bxs-drawer-backdrop";
      document.body.append(backdrop);
    }
    if (!drawer) {
      drawer = document.createElement("aside");
      drawer.className = "bxs-drawer";
      drawer.innerHTML = `
        <div class="bxs-drawer__head">
          <span>BxScan Menu</span>
          <button type="button" class="bxs-drawer__close" aria-label="Close">✕</button>
        </div>
        <nav class="bxs-drawer__nav">
          <a class="bxs-drawer__link" href="/index.html">Portal Home</a>
          <a class="bxs-drawer__link" href="/bx-explorer/block.html?view=overview">Block Overview</a>
          <a class="bxs-drawer__link" href="/bx-wallet/wallet.html?view=transfer">Wallet Transfer</a>
          <a class="bxs-drawer__link" href="/bx-charts/charts.html">Charts</a>
          <a class="bxs-drawer__link" href="/auth.html">Login</a>
        </nav>
      `;
      document.body.append(drawer);
    }

    const menuBtn = actions.querySelector(".bxs-menu-btn");
    const closeBtn = drawer.querySelector(".bxs-drawer__close");
    const toggle = (open) => {
      drawer.classList.toggle("is-open", open);
      backdrop.classList.toggle("is-open", open);
    };
    menuBtn.onclick = () => toggle(true);
    closeBtn.onclick = () => toggle(false);
    backdrop.onclick = () => toggle(false);
  }

  function syncSingleBanner() {
    const header = document.querySelector("header, .bxs-header");
    const banners = [
      ...document.querySelectorAll(
        ".bxs-unified-banner, .bxs-banner-full, .bxs-pinned-banner, .bxs-banner-fix"
      )
    ];
    document.querySelectorAll(".bxs-service-photo-banner").forEach((el) => el.remove());
    if (!banners.length) return;
    const primary = banners[0];
    banners.slice(1).forEach((el) => el.remove());
    if (header && primary.previousElementSibling !== header) {
      header.insertAdjacentElement("afterend", primary);
    }
  }

  function boot() {
    ensureHeaderAndControls();
    syncSingleBanner();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
