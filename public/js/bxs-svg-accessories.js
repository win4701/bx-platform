(() => {
  const SEARCH_SVG = `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7"></circle>
      <line x1="20" y1="20" x2="16.65" y2="16.65"></line>
    </svg>
  `.trim();

  function upgradeSearchButtons() {
    const selectors = [
      ".search-btn",
      "form[role='search'] button",
      ".search-bar button",
      ".search-box button",
      ".search-wrap button",
      "button[type='submit']"
    ].join(", ");

    document.querySelectorAll(selectors).forEach((btn) => {
      const text = (btn.textContent || "").trim().toLowerCase();
      const isSearchBtn =
        btn.classList.contains("search-btn") ||
        text === "search" ||
        text === "بحث" ||
        btn.closest("form[role='search'], .search-bar, .search-box, .search-wrap");

      if (!isSearchBtn) return;

      btn.classList.add("bxs-search-icon-btn");
      btn.setAttribute("aria-label", "Search");
      btn.setAttribute("title", "Search");
      if (!btn.querySelector("svg")) {
        btn.innerHTML = SEARCH_SVG;
      }
    });
  }

  // التنفيذ الفوري + مراقبة أي عناصر تُضاف ديناميكياً بعد تحميل الصفحة
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", upgradeSearchButtons);
  } else {
    upgradeSearchButtons();
  }

  const observer = new MutationObserver(() => upgradeSearchButtons());
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
