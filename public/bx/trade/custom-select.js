
/* =========================================================
   BLOXIO — CUSTOM SELECT
   Version: 2.0.0
   Vanilla JavaScript | Accessible | Mobile Friendly
   ========================================================= */

(() => {
  'use strict';

  const SELECTOR = '.custom-select';
  const TRIGGER_SELECTOR = '.custom-select-trigger';
  const MENU_SELECTOR = '.custom-select-menu';
  const OPTION_SELECTOR = '.custom-select-option';
  const VALUE_SELECTOR = '.custom-select-value';
  const INPUT_SELECTOR = 'input[type="hidden"]';

  const initialized = new WeakSet();
  let generatedId = 0;

  /* ---------------------------------------------------------
     HELPERS
  --------------------------------------------------------- */

  const getParts = (select) => ({
    trigger: select.querySelector(TRIGGER_SELECTOR),
    menu: select.querySelector(MENU_SELECTOR),
    value: select.querySelector(VALUE_SELECTOR),
    input: select.querySelector(INPUT_SELECTOR)
  });

  const getOptions = (select) =>
    Array.from(select.querySelectorAll(OPTION_SELECTOR))
      .filter(option => !option.hasAttribute('disabled'));

  const getSelectedOption = (select) => {
    const { input } = getParts(select);
    if (!input) return null;

    return getOptions(select).find(
      option => option.dataset.value === input.value
    ) || null;
  };

  const closeSelect = (select, restoreFocus = false) => {
    if (!select) return;

    const { trigger } = getParts(select);

    select.classList.remove('open');

    if (trigger) {
      trigger.setAttribute('aria-expanded', 'false');

      if (restoreFocus) trigger.focus();
    }
  };

  const closeOtherSelects = (currentSelect) => {
    document.querySelectorAll(`${SELECTOR}.open`).forEach(select => {
      if (select !== currentSelect) {
        closeSelect(select);
      }
    });
  };

  const openSelect = (select) => {
    const { trigger, menu } = getParts(select);

    if (!trigger || !menu || select.classList.contains('open')) return;

    closeOtherSelects(select);

    select.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');
  };

  /* ---------------------------------------------------------
     OPTION SELECTION
  --------------------------------------------------------- */

  const selectOption = (select, option) => {
    if (!select || !option || option.hasAttribute('disabled')) return;

    const { trigger, menu, value, input } = getParts(select);

    if (!trigger || !menu || !value || !input) return;

    const nextValue = option.dataset.value ?? option.textContent.trim();

    value.textContent = option.textContent.trim();
    input.value = nextValue;

    menu.querySelectorAll(OPTION_SELECTOR).forEach(item => {
      const selected = item === option;

      item.setAttribute('aria-selected', String(selected));
      item.classList.toggle('selected', selected);
    });

    // Notify existing application logic.
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    closeSelect(select, true);
  };

  /* ---------------------------------------------------------
     INITIALIZATION
  --------------------------------------------------------- */

  const initializeSelect = (select) => {
    if (!(select instanceof Element) || initialized.has(select)) return;

    const { trigger, menu, value, input } = getParts(select);

    if (!trigger || !menu || !value || !input) return;

    initialized.add(select);

    if (!menu.id) {
      menu.id = `bx-select-menu-${++generatedId}`;
    }

    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', menu.id);

    menu.setAttribute('role', 'listbox');

    if (!trigger.hasAttribute('tabindex') &&
        !['BUTTON', 'INPUT'].includes(trigger.tagName)) {
      trigger.setAttribute('tabindex', '0');
    }

    // Initialize options and current selection.
    menu.querySelectorAll(OPTION_SELECTOR).forEach(option => {
      option.setAttribute('role', 'option');

      if (!option.hasAttribute('tabindex')) {
        option.setAttribute('tabindex', '-1');
      }
    });

    const selected = getSelectedOption(select);

    if (selected) {
      value.textContent = selected.textContent.trim();

      menu.querySelectorAll(OPTION_SELECTOR).forEach(option => {
        const isSelected = option === selected;

        option.setAttribute('aria-selected', String(isSelected));
        option.classList.toggle('selected', isSelected);
      });
    } else {
      menu.querySelectorAll(OPTION_SELECTOR).forEach(option => {
        option.setAttribute('aria-selected', 'false');
        option.classList.remove('selected');
      });
    }

    // Toggle menu.
    trigger.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();

      if (select.classList.contains('open')) {
        closeSelect(select);
      } else {
        openSelect(select);
      }
    });

    // Select options using event delegation.
    menu.addEventListener('click', event => {
      const option = event.target.closest(OPTION_SELECTOR);

      if (!option || !menu.contains(option)) return;

      event.preventDefault();
      selectOption(select, option);
    });

    // Keep the display synchronized with external input changes.
    input.addEventListener('change', () => {
      const selectedOption = getSelectedOption(select);

      if (!selectedOption) return;

      value.textContent = selectedOption.textContent.trim();

      menu.querySelectorAll(OPTION_SELECTOR).forEach(option => {
        const isSelected = option === selectedOption;

        option.setAttribute('aria-selected', String(isSelected));
        option.classList.toggle('selected', isSelected);
      });
    });
  };

  /* ---------------------------------------------------------
     KEYBOARD ACCESSIBILITY
  --------------------------------------------------------- */

  document.addEventListener('keydown', event => {
    const select = event.target.closest(SELECTOR);

    if (!select) return;

    const { trigger } = getParts(select);
    if (!trigger) return;

    const options = getOptions(select);
    if (!options.length) return;

    const activeIndex = options.indexOf(document.activeElement);
    const isOpen = select.classList.contains('open');

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();

        if (!isOpen) {
          openSelect(select);
          options[0].focus();
          return;
        }

        options[Math.min(activeIndex + 1, options.length - 1)].focus();
        break;
      }

      case 'ArrowUp': {
        event.preventDefault();

        if (!isOpen) {
          openSelect(select);
          options[options.length - 1].focus();
          return;
        }

        options[Math.max(activeIndex - 1, 0)].focus();
        break;
      }

      case 'Home':
        if (isOpen) {
          event.preventDefault();
          options[0].focus();
        }
        break;

      case 'End':
        if (isOpen) {
          event.preventDefault();
          options[options.length - 1].focus();
        }
        break;

      case 'Enter':
      case ' ': {
        if (isOpen && activeIndex >= 0) {
          event.preventDefault();
          selectOption(select, options[activeIndex]);
        } else if (event.target === trigger) {
          event.preventDefault();
          openSelect(select);
          getSelectedOption(select)?.focus() || options[0].focus();
        }
        break;
      }

      case 'Escape':
        if (isOpen) {
          event.preventDefault();
          closeSelect(select, true);
        }
        break;

      case 'Tab':
        closeSelect(select);
        break;
    }
  });

  /* ---------------------------------------------------------
     GLOBAL OUTSIDE CLICK
  --------------------------------------------------------- */

  document.addEventListener('click', event => {
    document.querySelectorAll(`${SELECTOR}.open`).forEach(select => {
      if (!select.contains(event.target)) {
        closeSelect(select);
      }
    });
  });

  /* ---------------------------------------------------------
     FORM RESET
  --------------------------------------------------------- */

  document.addEventListener('reset', event => {
    const form = event.target;

    if (!(form instanceof HTMLFormElement)) return;

    requestAnimationFrame(() => {
      form.querySelectorAll(SELECTOR).forEach(select => {
        const { input, value, menu } = getParts(select);

        if (!input || !value || !menu) return;

        const selected = getSelectedOption(select);

        if (selected) {
          value.textContent = selected.textContent.trim();
        }

        menu.querySelectorAll(OPTION_SELECTOR).forEach(option => {
          const isSelected = option === selected;

          option.setAttribute('aria-selected', String(isSelected));
          option.classList.toggle('selected', isSelected);
        });

        closeSelect(select);
      });
    });
  });

  /* ---------------------------------------------------------
     INITIALIZE EXISTING AND DYNAMIC SELECTS
  --------------------------------------------------------- */

  const initializeAll = (root = document) => {
    if (root.matches?.(SELECTOR)) {
      initializeSelect(root);
    }

    root.querySelectorAll?.(SELECTOR).forEach(initializeSelect);
  };

  const start = () => {
    initializeAll();

    // Support custom selects added dynamically.
    const observer = new MutationObserver(records => {
      records.forEach(record => {
        record.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            initializeAll(node);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  // Public API for application integration.
  window.BLOXIO_CUSTOM_SELECT = Object.freeze({
    init: initializeAll,
    closeAll: () => {
      document.querySelectorAll(`${SELECTOR}.open`).forEach(closeSelect);
    },
    select: selectOption
  });

})();
