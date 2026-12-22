(() => {
  const SPRITE_URL = "/assets/icons/sprite.svg?v=20261224";

  function makeUseIcon(symbolId, size = 20, cls = "bxs-svg-icon") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", cls);
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#${symbolId}`);
    svg.appendChild(use);
    return svg;
  }

  async function mountSprite() {
    if (document.getElementById("bxs-svg-sprite-host")) return;
    try {
      const res = await fetch(SPRITE_URL, { cache: "force-cache" });
      if (!res.ok) return;
      const text = await res.text();
      const host = document.createElement("div");
      host.id = "bxs-svg-sprite-host";
      host.style.display = "none";
      host.innerHTML = text;
      document.body.prepend(host);
    } catch (_) {
      // Ignore network hiccup silently
    }
  }

  function hydrateDataIcons() {
    document.querySelectorAll("[data-bxs-icon]").forEach((el) => {
      if (el.querySelector("svg.bxs-svg-icon")) return;
      const id = el.getAttribute("data-bxs-icon");
      const size = Number(el.getAttribute("data-bxs-size") || 20);
      if (id) el.prepend(makeUseIcon(id, size));
    });
  }

  function upgradeSearchButtons() {
    document.querySelectorAll(".search-btn, form[role='search'] button[type='submit']").forEach((btn) => {
      if (btn.querySelector("svg")) return;
      btn.setAttribute("aria-label", btn.getAttribute("aria-label") || "Search");
      btn.innerHTML = "";
      btn.appendChild(makeUseIcon("bxs-search", 19));
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await mountSprite();
    hydrateDataIcons();
    upgradeSearchButtons();
  });

  window.BxsIcons = { makeUseIcon, hydrateDataIcons };
})();
