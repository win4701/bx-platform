/* =========================================================
   BLOXIO AUTH PAGE LOGIC
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    const tabs = document.querySelectorAll('.auth-tab');
    const forms = {
        login: document.getElementById('loginForm'),
        register: document.getElementById('registerForm')
    };
    const msgBox = document.getElementById('authMessage');

    // 1. التبديل بين التبويبات بناءً على الرابط (Hash)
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

    // قراءة الرابط لمعرفة أي تبويب يجب فتحه
    if (window.location.hash === '#register') {
        switchTab('register');
    } else {
        switchTab('login');
    }

    // ربط أحداث النقر
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            window.location.hash = tab.dataset.tab;
            switchTab(tab.dataset.tab);
        });
    });

    // 2. إدارة الرسائل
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

    // 3. محاكاة تسجيل الدخول
    if (forms.login) {
        forms.login.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value.trim();
            const pass = document.getElementById('loginPassword').value;

            if (!email || !pass) return showMessage("Please fill in all fields.", "error");

            const btn = forms.login.querySelector('button[type="submit"]');
            btn.textContent = "Logging in...";
            btn.disabled = true;

            setTimeout(() => {
                btn.textContent = "Login Securely";
                btn.disabled = false;
                showMessage("Login successful! Redirecting...", "success");
                setTimeout(() => window.location.href = "/index.html", 1500);
            }, 1500);
        });
    }

    // 4. محاكاة إنشاء حساب
    if (forms.register) {
        forms.register.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('registerEmail').value.trim();
            const pass = document.getElementById('registerPassword').value;
            const terms = document.getElementById('agreeTerms').checked;

            if (!email || !pass) return showMessage("Please fill in all fields.", "error");
            if (!terms) return showMessage("Please accept the Terms & Privacy.", "error");

            const btn = forms.register.querySelector('button[type="submit"]');
            btn.textContent = "Creating...";
            btn.disabled = true;

            setTimeout(() => {
                btn.textContent = "Create Account";
                btn.disabled = false;
                showMessage("Account created! Redirecting...", "success");
                setTimeout(() => window.location.href = "/index.html", 1500);
            }, 1500);
        });
    }
});
