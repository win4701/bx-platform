/* =========================================================
   BLOXIO — CUSTOM SELECT V3.0
   public/bx/trade/custom-select.js
========================================================= */

(() => {
  "use strict";

  const SELECTOR = ".custom-select";
  const TRIGGER = ".custom-select-trigger";
  const MENU = ".custom-select-menu";
  const OPTION = ".custom-select-option";
  const VALUE = ".custom-select-value";
  const INPUT = 'input[type="hidden"]';

  const initialized = new WeakSet();
  let idCounter = 0;

  /* ---------------------------------------------------------
     HELPERS
  --------------------------------------------------------- */

  const parts = (sel) => ({
    trigger: sel.querySelector(TRIGGER),
    menu: sel.querySelector(MENU),
    value: sel.querySelector(VALUE),
    input: sel.querySelector(INPUT),
  });

  const options = (sel) =>
    Array.from(sel.querySelectorAll(OPTION)).filter(o => !o.hasAttribute("disabled"));

  const findOption = (sel, value) => {
    if (value == null) return null;
    return options(sel).find(o => String(o.dataset.value) === String(value)) || null;
  };

  const findSelected = (sel) => {
    const { input } = parts(sel);
    if (!input) return null;
    return findOption(sel, input.value);
  };

  const setOptionState = (sel, active) => {
    sel.querySelectorAll(OPTION).forEach(opt => {
      const is = opt === active;
      opt.setAttribute("aria-selected", String(is));
      opt.classList.toggle("selected", is);
    });
  };

  /* ---------------------------------------------------------
     OPEN / CLOSE
  --------------------------------------------------------- */

  const closeSelect = (sel, restoreFocus = false) => {
    if (!sel) return;
    const { trigger } = parts(sel);
    sel.classList.remove("open");
    trigger?.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger?.focus();
  };

  const closeOthers = (current) => {
    document.querySelectorAll(`${SELECTOR}.open`).forEach(sel => {
      if (sel !== current) closeSelect(sel);
    });
  };

  const openSelect = (sel) => {
    const { trigger, menu } = parts(sel);
    if (!trigger || !menu || sel.classList.contains("open")) return;
    closeOthers(sel);
    sel.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
  };

  /* ---------------------------------------------------------
     SYNC VISUAL FROM INPUT  (NEW in V3)
  --------------------------------------------------------- */

  const syncFromInput = (sel, dispatch = false) => {
    const { value, input } = parts(sel);
    if (!value || !input) return;

    const selected = findOption(sel, input.value);
    if (selected) {
      value.textContent = selected.textContent.trim();
      setOptionState(sel, selected);
    } else {
      // input value doesn't match any option — show first option as visual
      const first = options(sel)[0];
      if (first) {
        value.textContent = first.textContent.trim();
        setOptionState(sel, first);
      }
    }

    if (dispatch) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };

  /* ---------------------------------------------------------
     SELECT OPTION
  --------------------------------------------------------- */

  const selectOption = (sel, option) => {
    if (!sel || !option || option.hasAttribute("disabled")) return;

    const { trigger, menu, value, input } = parts(sel);
    if (!trigger || !menu || !value || !input) return;

    const nextValue = option.dataset.value ?? option.textContent.trim();

    value.textContent = option.textContent.trim();
    input.value = nextValue;
    setOptionState(sel, option);

    // Native events for trade.js / market.js
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));

    // Custom event for subscribers
    sel.dispatchEvent(new CustomEvent("bloxio:select-change", {
      bubbles: true,
      detail: {
        id: input.id,
        value: nextValue,
        label: option.textContent.trim(),
        select: sel,
      },
    }));

    closeSelect(sel, true);
  };

  /* ---------------------------------------------------------
     PROGRAMMATIC SET  (NEW in V3)
  --------------------------------------------------------- */

  const setValue = (id, value, { dispatch = true } = {}) => {
    if (!id) return false;
    const input = document.getElementById(id);
    if (!input) return false;

    const sel = input.closest(SELECTOR);
    if (!sel) {
      input.value = value;
      if (dispatch) {
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return true;
    }

    const option = findOption(sel, value);
    if (!option) {
      // No matching option — still update value + trigger text
      const { value: valueEl } = parts(sel);
      input.value = value;
      if (valueEl) valueEl.textContent = value;
      if (dispatch) {
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return false;
    }

    const { value: valueEl } = parts(sel);
    valueEl.textContent = option.textContent.trim();
    input.value = String(option.dataset.value);
    setOptionState(sel, option);

    if (dispatch) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  };

  /* ---------------------------------------------------------
     INITIALIZE
  --------------------------------------------------------- */

  const initializeSelect = (sel) => {
    if (!(sel instanceof Element) || initialized.has(sel)) return;

    const { trigger, menu, value, input } = parts(sel);
    if (!trigger || !menu || !value || !input) return;

    initialized.add(sel);

    if (!menu.id) menu.id = `bx-select-menu-${++idCounter}`;

    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", menu.id);
    menu.setAttribute("role", "listbox");

    if (!trigger.hasAttribute("tabindex") && !["BUTTON", "INPUT"].includes(trigger.tagName)) {
      trigger.setAttribute("tabindex", "0");
    }

    menu.querySelectorAll(OPTION).forEach(opt => {
      opt.setAttribute("role", "option");
      if (!opt.hasAttribute("tabindex")) opt.setAttribute("tabindex", "-1");
    });

    // ← FIX V3: read input.value first (was previously ignored)
    syncFromInput(sel, false);

    // Toggle
    trigger.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      if (sel.classList.contains("open")) closeSelect(sel);
      else openSelect(sel);
    });

    // Option click
    menu.addEventListener("click", e => {
      const opt = e.target.closest(OPTION);
      if (!opt || !menu.contains(opt)) return;
      e.preventDefault();
      selectOption(sel, opt);
    });

    // External input mutation → visual sync
    input.addEventListener("change", () => syncFromInput(sel, false));
  };

  /* ---------------------------------------------------------
     KEYBOARD
  --------------------------------------------------------- */

  document.addEventListener("keydown", e => {
    const sel = e.target.closest(SELECTOR);
    if (!sel) return;

    const { trigger } = parts(sel);
    if (!trigger) return;

    const opts = options(sel);
    if (!opts.length) return;

    const activeIndex = opts.indexOf(document.activeElement);
    const open = sel.classList.contains("open");

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        if (!open) { openSelect(sel); opts[0].focus(); return; }
        opts[Math.min(activeIndex + 1, opts.length - 1)].focus();
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        if (!open) { openSelect(sel); opts[opts.length - 1].focus(); return; }
        opts[Math.max(activeIndex - 1, 0)].focus();
        break;
      }
      case "Home":
        if (open) { e.preventDefault(); opts[0].focus(); }
        break;
      case "End":
        if (open) { e.preventDefault(); opts[opts.length - 1].focus(); }
        break;
      case "Enter":
      case " ": {
        if (open && activeIndex >= 0) {
          e.preventDefault();
          selectOption(sel, opts[activeIndex]);
        } else if (e.target === trigger) {
          e.preventDefault();
          openSelect(sel);
          (findSelected(sel) || opts[0]).focus();
        }
        break;
      }
      case "Escape":
        if (open) { e.preventDefault(); closeSelect(sel, true); }
        break;
      case "Tab":
        closeSelect(sel);
        break;
    }
  });

  /* ---------------------------------------------------------
     GLOBAL OUTSIDE CLICK
  --------------------------------------------------------- */

  document.addEventListener("click", e => {
    document.querySelectorAll(`${SELECTOR}.open`).forEach(sel => {
      if (!sel.contains(e.target)) closeSelect(sel);
    });
  });

  /* ---------------------------------------------------------
     FORM RESET
  --------------------------------------------------------- */

  document.addEventListener("reset", e => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    requestAnimationFrame(() => {
      form.querySelectorAll(SELECTOR).forEach(sel => {
        const { input } = parts(sel);
        if (!input) return;
        // Restore to first option or default
        const first = options(sel)[0];
        if (first) {
          input.value = first.dataset.value;
          syncFromInput(sel, false);
        }
        closeSelect(sel);
      });
    });
  });

  /* ---------------------------------------------------------
     INITIALIZE ALL + OBSERVER
  --------------------------------------------------------- */

  const initializeAll = (root = document) => {
    if (root.matches?.(SELECTOR)) initializeSelect(root);
    root.querySelectorAll?.(SELECTOR).forEach(initializeSelect);
  };

  let observer = null;
  const start = () => {
    initializeAll();

    observer = new MutationObserver(records => {
      records.forEach(r => {
        r.addedNodes.forEach(n => {
          if (n.nodeType === Node.ELEMENT_NODE &&
              !n.classList?.contains("custom-select-menu")) {
            initializeAll(n);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  /* ---------------------------------------------------------
     PUBLIC API V3
  --------------------------------------------------------- */

  window.BLOXIO_CUSTOM_SELECT = Object.freeze({
    init: initializeAll,
    setValue,
    sync: (id) => {
      if (!id) {
        document.querySelectorAll(SELECTOR).forEach(s => syncFromInput(s, false));
        return;
      }
      const input = document.getElementById(id);
      const sel = input?.closest(SELECTOR);
      if (sel) syncFromInput(sel, false);
    },
    closeAll: () => {
      document.querySelectorAll(`${SELECTOR}.open`).forEach(s => closeSelect(s));
    },
    select: selectOption,
    getValue: (id) => document.getElementById(id)?.value || "",
    destroy: () => {
      if (observer) observer.disconnect();
      observer = null;
    },
  });

})();
