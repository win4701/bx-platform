/* ==========================================================================
   BLOXIO IA WORKSPACE — V2 (Refactored & Enhanced)
   File: public/bx/ia.js
   No external provider is called. Connect an authorized backend before enabling live answers.
========================================================================== */
"use strict";

(() => {
  /* ========================================================================
     01. ICON ADAPTER
  ======================================================================== */

  const BLOXIO_ICON = (() => {
    const resolve = (kind, code, fallback = "") => {
      const api = window.BLOXIO_ICONS;
      try {
        const fn = api && api[kind];
        return typeof fn === "function" ? (fn.call(api, code) || fallback) : fallback;
      } catch (_) { return fallback; }
    };

    const apply = (button, name, label) => {
      if (!button || button.querySelector(".bloxio-js-icon")) return;
      const src = resolve("action", name);
      if (!src) return;
      const img = document.createElement("img");
      img.className = "bloxio-js-icon";
      img.src = src;
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      img.width = 18;
      img.height = 18;
      img.style.cssText = "width:18px;height:18px;object-fit:contain;vertical-align:middle;margin-inline-end:8px";
      button.prepend(img);
      if (label) button.setAttribute("aria-label", label);
    };

    return Object.freeze({ resolve, apply });
  })();

  /* ========================================================================
     02. CONSTANTS
  ======================================================================== */

  const MODE_NAMES = {
    general: "General assistance",
    markets: "Market intelligence",
    portfolio: "Portfolio context",
    bloxio: "BLOXIO platform guidance"
  };

  const MAX_PROMPT_LENGTH = 6000;

  /* ========================================================================
     03. INITIALIZATION
  ======================================================================== */

  const init = () => {
    if (document.body?.dataset.page !== "ia") return;

    const form = document.getElementById("iaPromptForm");
    if (!form || form.dataset.iaReady === "1") return;
    form.dataset.iaReady = "1";

    /* ---------- DOM References ---------- */
    const prompt = document.getElementById("iaPrompt");
    const send = document.getElementById("iaSendBtn");
    const count = document.getElementById("iaCharCount");
    const conversation = document.getElementById("iaConversation");
    const modeLabel = document.getElementById("iaModeLabel");
    const clearBtn = document.getElementById("iaClearBtn");

    if (!prompt || !send || !conversation) {
      console.warn("[BLOXIO IA] Missing critical elements. IA workspace disabled.");
      return;
    }

    /* ---------- Apply Icons ---------- */
    BLOXIO_ICON.apply(send, "send", "Send prompt");
    BLOXIO_ICON.apply(clearBtn, "trash", "Clear workspace");

    /* ---------- State ---------- */
    let activeMode = "general";

    /* ========================================================================
       04. COMPOSER MANAGEMENT
    ======================================================================== */

    const updateComposer = () => {
      const value = prompt.value;
      const length = value.length;

      // تحديث العداد
      if (count) {
        count.textContent = `${length} / ${MAX_PROMPT_LENGTH}`;
      }

      // التحقق من الحد الأقصى
      if (length > MAX_PROMPT_LENGTH) {
        // قص النص إلى الحد الأقصى
        prompt.value = value.slice(0, MAX_PROMPT_LENGTH);
        if (count) count.textContent = `${MAX_PROMPT_LENGTH} / ${MAX_PROMPT_LENGTH}`;
      }

      // تفعيل زر الإرسال بناءً على وجود نص
      const hasText = value.trim().length > 0;
      send.disabled = !hasText;
      send.setAttribute("aria-disabled", String(!hasText));
    };

    /* ========================================================================
       05. MODE SELECTION
    ======================================================================== */

    document.querySelectorAll("[data-ia-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        activeMode = button.dataset.iaMode || "general";

        document.querySelectorAll("[data-ia-mode]").forEach((item) => {
          const selected = item === button;
          item.classList.toggle("active", selected);
          item.setAttribute("aria-selected", String(selected));
        });

        if (modeLabel) {
          modeLabel.textContent = MODE_NAMES[activeMode] || MODE_NAMES.general;
        }

        prompt.focus();
      });
    });

    /* ========================================================================
       06. QUICK PROMPTS
    ======================================================================== */

    document.querySelectorAll("[data-ia-prompt]").forEach((button) => {
      button.addEventListener("click", () => {
        prompt.value = button.dataset.iaPrompt || "";
        updateComposer();
        prompt.focus();
        document.getElementById("iaWorkspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    /* ========================================================================
       07. PROMPT INPUT LISTENER
    ======================================================================== */

    prompt.addEventListener("input", updateComposer);

    /* ========================================================================
       08. FORM SUBMISSION
    ======================================================================== */

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const value = prompt.value.trim();
      if (!value) return;

      // عرض رسالة المستخدم
      const draft = document.createElement("div");
      draft.className = "ia-user-draft";
      const text = document.createElement("span");
      text.textContent = value;
      draft.appendChild(text);
      conversation.appendChild(draft);

      // عرض إشعار بعدم الاتصال
      const notice = document.createElement("div");
      notice.className = "ia-connection-notice";
      notice.setAttribute("role", "status");

      const icon = document.createElement("span");
      icon.textContent = "i";

      const content = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = "Request saved in this view only";
      const detail = document.createElement("p");
      detail.textContent = `Mode: ${MODE_NAMES[activeMode]}. No AI backend is connected, so this request was not sent and no answer was generated.`;
      content.append(heading, detail);
      notice.append(icon, content);
      conversation.appendChild(notice);

      // مسح الإدخال
      prompt.value = "";
      updateComposer();
      conversation.scrollTop = conversation.scrollHeight;
    });

    /* ========================================================================
       09. CLEAR WORKSPACE
    ======================================================================== */

    clearBtn?.addEventListener("click", () => {
      prompt.value = "";
      conversation.replaceChildren();

      const empty = document.createElement("div");
      empty.className = "ia-welcome-message";

      const avatar = document.createElement("div");
      avatar.className = "ia-message-avatar";
      avatar.textContent = "✦";

      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = "Workspace cleared";
      const description = document.createElement("p");
      description.textContent = "Start a new request. Live responses remain unavailable until an authorized AI backend is connected.";
      content.append(title, description);

      empty.append(avatar, content);
      conversation.appendChild(empty);

      updateComposer();
    });

    /* ========================================================================
       10. INITIAL UPDATE
    ======================================================================== */

    updateComposer();
  };

  /* ========================================================================
     11. BOOTSTRAP
  ======================================================================== */

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
