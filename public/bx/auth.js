/* =========================================================
   BLOXIO AUTH PAGE LOGIC — V2 (Refactored & Enhanced)
   File: public/bx/auth.js
========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  /* ========================================================================
     01. DOM REFERENCES
  ======================================================================== */

  const tabs = document.querySelectorAll(".auth-tab");
  const forms = {
    login: document.getElementById("loginForm"),
    register: document.getElementById("registerForm")
  };
  const msgBox = document.getElementById("authMessage");

  /* ========================================================================
     02. UTILITIES
  ======================================================================== */

  function isValidEmail(email) {
    // تحقق بسيط من تنسيق البريد الإلكتروني
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
  }

  function setButtonLoading(button, text = "Processing...") {
    if (!button) return;
    button.dataset.originalText = button.textContent;
    button.textContent = text;
    button.disabled = true;
  }

  function resetButton(button) {
    if (!button) return;
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }

  /* ========================================================================
     03. MESSAGE MANAGEMENT
  ======================================================================== */

  function showMessage(text, type = "error") {
    if (!msgBox) return;
    msgBox.textContent = text;
    msgBox.className = `auth-message ${type}`;
  }

  function hideMessage() {
    if (!msgBox) return;
    msgBox.className = "auth-message";
    msgBox.textContent = "";
  }

  /* ========================================================================
     04. TAB SWITCHING
  ======================================================================== */

  function switchTab(tabName) {
    tabs.forEach(tab => {
      const isTarget = tab.dataset.tab === tabName;
      tab.classList.toggle("active", isTarget);
      tab.setAttribute("aria-selected", String(isTarget));
    });

    Object.keys(forms).forEach(key => {
      if (forms[key]) {
        forms[key].classList.toggle("active", key === tabName);
      }
    });

    hideMessage();
  }

  // قراءة الرابط لمعرفة أي تبويب يجب فتحه
  if (window.location.hash === "#register") {
    switchTab("register");
  } else {
    switchTab("login");
  }

  // ربط أحداث النقر
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      window.location.hash = tab.dataset.tab;
      switchTab(tab.dataset.tab);
    });
  });

  /* ========================================================================
     05. LOGIN FORM (Simulation)
  ======================================================================== */

  if (forms.login) {
    forms.login.addEventListener("submit", (e) => {
      e.preventDefault();

      const emailInput = document.getElementById("loginEmail");
      const passInput = document.getElementById("loginPassword");
      const email = emailInput?.value.trim() || "";
      const pass = passInput?.value || "";

      // التحقق من الحقول
      if (!email || !pass) {
        return showMessage("Please fill in all fields.", "error");
      }

      if (!isValidEmail(email)) {
        return showMessage("Please enter a valid email address.", "error");
      }

      const btn = forms.login.querySelector('button[type="submit"]');
      setButtonLoading(btn, "Logging in...");

      // محاكاة تسجيل الدخول (يجب استبدالها بـ API حقيقي)
      setTimeout(() => {
        resetButton(btn);
        showMessage("Login successful! Redirecting...", "success");
        setTimeout(() => {
          window.location.href = "/index.html";
        }, 1500);
      }, 1500);
    });
  }

  /* ========================================================================
     06. REGISTER FORM (Simulation)
  ======================================================================== */

  if (forms.register) {
    forms.register.addEventListener("submit", (e) => {
      e.preventDefault();

      const emailInput = document.getElementById("registerEmail");
      const passInput = document.getElementById("registerPassword");
      const termsInput = document.getElementById("agreeTerms");
      const email = emailInput?.value.trim() || "";
      const pass = passInput?.value || "";
      const terms = termsInput?.checked || false;

      // التحقق من الحقول
      if (!email || !pass) {
        return showMessage("Please fill in all fields.", "error");
      }

      if (!isValidEmail(email)) {
        return showMessage("Please enter a valid email address.", "error");
      }

      if (pass.length < 8) {
        return showMessage("Password must be at least 8 characters.", "error");
      }

      if (!terms) {
        return showMessage("Please accept the Terms & Privacy.", "error");
      }

      const btn = forms.register.querySelector('button[type="submit"]');
      setButtonLoading(btn, "Creating...");

      // محاكاة إنشاء حساب (يجب استبدالها بـ API حقيقي)
      setTimeout(() => {
        resetButton(btn);
        showMessage("Account created! Redirecting...", "success");
        setTimeout(() => {
          window.location.href = "/index.html";
        }, 1500);
      }, 1500);
    });
  }
});
