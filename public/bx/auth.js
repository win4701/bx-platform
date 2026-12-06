/* =========================================================
   BLOXIO AUTH ENGINE V11.0 — Vanilla JS (Frontend Only)
   ========================================================= */

(function() {
    "use strict";

    // 1. عناصر DOM
    const tabs = document.querySelectorAll('.auth-tab');
    const forms = {
        login: document.getElementById('loginForm'),
        register: document.getElementById('registerForm')
    };
    const msgBox = document.getElementById('authMessage');

    // 2. التبديل بين التبويبات
    function switchTab(tabName) {
        // تحديث الأزرار
        tabs.forEach(tab => {
            const isTarget = tab.dataset.tab === tabName;
            tab.classList.toggle('active', isTarget);
            tab.setAttribute('aria-selected', String(isTarget));
        });

        // تحديث النماذج
        Object.keys(forms).forEach(key => {
            if (forms[key]) {
                forms[key].classList.toggle('active', key === tabName);
            }
        });

        // مسح الرسائل
        hideMessage();
    }

    tabs.forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // 3. إدارة الرسائل
    function showMessage(text, type = 'error') {
        if (!msgBox) return;
        msgBox.textContent = text;
        msgBox.className = `auth-message ${type}`;
    }

    function hideMessage() {
        if (!msgBox) return;
        msgBox.className = 'auth-message';
        msgBox.textContent = '';
    }

    // 4. محاكاة تسجيل الدخول (Email)
    forms.login.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim();
        const pass = document.getElementById('loginPassword').value;

        if (!email || !pass) {
            return showMessage("Please fill in all fields.", "error");
        }

        const btn = document.getElementById('loginSubmitBtn');
        const spinner = btn.querySelector('.spinner');
        const label = btn.querySelector('span');

        btn.disabled = true;
        spinner.classList.remove('hidden');
        label.textContent = "Signing in...";

        // Simulate API Call
        setTimeout(() => {
            btn.disabled = false;
            spinner.classList.add('hidden');
            label.textContent = "Sign In";
            
            // Simulated success
            showMessage("Login successful! Redirecting...", "success");
            setTimeout(() => {
                window.location.href = "/index.html"; // Redirect
            }, 1500);
        }, 1500);
    });

    // 5. محاكاة إنشاء حساب (Email)
    forms.register.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('registerEmail').value.trim();
        const pass = document.getElementById('registerPassword').value;

        if (!email || !pass) {
            return showMessage("Please fill in all fields.", "error");
        }

        const btn = document.getElementById('registerSubmitBtn');
        const spinner = btn.querySelector('.spinner');
        const label = btn.querySelector('span');

        btn.disabled = true;
        spinner.classList.remove('hidden');
        label.textContent = "Creating account...";

        // Simulate API Call
        setTimeout(() => {
            btn.disabled = false;
            spinner.classList.add('hidden');
            label.textContent = "Create Account";
            
            showMessage("Account created successfully!", "success");
            setTimeout(() => {
                window.location.href = "/index.html"; // Redirect
            }, 1500);
        }, 1500);
    });

    // 6. أزرار تسجيل الدخول الأخرى (Mock)
    const socialBtns = {
        btnGoogle: "Google",
        btnApple: "Apple",
        btnWallet: "Wallet",
        btnPasskey: "Passkey",
        btnPhoneOtp: "Phone OTP"
    };

    Object.keys(socialBtns).forEach(id => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.addEventListener('click', () => {
                showMessage(`Redirecting to ${socialBtns[id]} authentication...`, "success");
                // In a real app: window.location.href = `/auth/oauth/${id.toLowerCase()}`;
                setTimeout(() => hideMessage(), 3000);
            });
        }
    });

})();
