/* =========================================================
   BLOXIO AUTH LOGIC — Standalone Page Handler
   ========================================================= */

(function () {
    "use strict";

    // 1. تحديد العناصر
    const tabs = document.querySelectorAll('.auth-tab');
    const forms = {
        login: document.getElementById('loginForm'),
        register: document.getElementById('registerForm')
    };
    const msgBox = document.getElementById('authMessage');

    // 2. التبديل بين التبويبات
    function switchTab(tabName) {
        tabs.forEach(tab => {
            const isTarget = tab.dataset.tab === tabName;
            tab.classList.toggle('active', isTarget);
            tab.setAttribute('aria-selected', String(isTarget));
        });

        Object.keys(forms).forEach(key => {
            if (forms[key]) {
                forms[key].classList.toggle('active', key === tabName);
            }
        });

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

    // 4. منطق تسجيل الدخول (Email)
    if (forms.login) {
        forms.login.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value.trim();
            const pass = document.getElementById('loginPassword').value;

            if (!email || !pass) {
                return showMessage("Please fill in all fields.", "error");
            }

            const btn = document.getElementById('loginBtn');
            btn.textContent = "Signing in...";
            btn.disabled = true;

            // محاكاة الاتصال بالخادم
            setTimeout(() => {
                btn.textContent = "Sign In";
                btn.disabled = false;
                showMessage("Login successful! Redirecting...", "success");
                setTimeout(() => { window.location.href = "/index.html"; }, 1200);
            }, 1500);
        });
    }

    // 5. منطق إنشاء حساب (Email)
    if (forms.register) {
        forms.register.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('registerEmail').value.trim();
            const pass = document.getElementById('registerPassword').value;

            if (!email || !pass) {
                return showMessage("Please fill in all fields.", "error");
            }

            const btn = document.getElementById('registerBtn');
            btn.textContent = "Creating account...";
            btn.disabled = true;

            // محاكاة الاتصال بالخادم
            setTimeout(() => {
                btn.textContent = "Create Account";
                btn.disabled = false;
                showMessage("Account created! Please sign in.", "success");
                setTimeout(() => switchTab('login'), 1500);
            }, 1500);
        });
    }

    // 6. أزرار تسجيل الدخول الأخرى (محاكاة)
    const socialBtns = {
        'btnGoogle': 'Google',
        'btnApple': 'Apple',
        'btnWallet': 'Wallet Connect',
        'btnPasskey': 'Passkey',
        'btnPhoneOtp': 'Phone OTP'
    };

    Object.keys(socialBtns).forEach(id => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.addEventListener('click', () => {
                showMessage(`Redirecting to ${socialBtns[id]}...`, "success");
                setTimeout(() => hideMessage(), 3000);
            });
        }
    });

})();
