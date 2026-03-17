// ============================================================
// log.js  —  Login / Signup page logic
// ============================================================

// Redirect already-logged-in users
(async function checkExistingSession() {
    var user = await Auth.getMe();
    if (user) Redirect.toDashboard(user.role);
})();

// ==================== TAB SWITCH ====================

function switchForm(form) {
    var loginForm  = document.getElementById("loginForm");
    var signupForm = document.getElementById("signupForm");
    var btns       = document.querySelectorAll(".toggle-btn");

    btns.forEach(function(b) { b.classList.remove("active"); });
    hideMessages();

    if (form === "login") {
        loginForm.classList.add("active");
        signupForm.classList.remove("active");
        btns[0].classList.add("active");
    } else {
        loginForm.classList.remove("active");
        signupForm.classList.add("active");
        btns[1].classList.add("active");
    }
}

// ==================== ROLE SELECT ====================

function selectRole(role) {
    document.querySelectorAll(".role-card").forEach(function(c) {
        c.classList.remove("selected");
    });
    var card = document.querySelector("[data-role='" + role + "']");
    if (card) card.classList.add("selected");
    document.getElementById("selectedRole").value = role;

    var deptGroup  = document.getElementById("deptGroup");
    var deptSelect = document.getElementById("department");

    if (role === "teacher") {
        deptGroup.style.display = "block";
        deptSelect.required = true;
    } else {
        deptGroup.style.display = "none";
        deptSelect.required = false;
        deptSelect.value = "";
    }
}

// ==================== MESSAGES ====================

function showError(msg) {
    var el = document.getElementById("errorMessage");
    document.getElementById("errorText").textContent = msg;
    el.classList.add("show");
    setTimeout(function() { el.classList.remove("show"); }, 5000);
}

function showSuccess(msg) {
    var el = document.getElementById("successMessage");
    document.getElementById("successText").textContent = msg;
    el.classList.add("show");
    setTimeout(function() { el.classList.remove("show"); }, 5000);
}

function hideMessages() {
    document.getElementById("errorMessage").classList.remove("show");
    document.getElementById("successMessage").classList.remove("show");
}

// ==================== LOGIN ====================

async function handleLogin(event) {
    event.preventDefault();
    hideMessages();

    var email    = document.getElementById("loginEmail").value.trim().toLowerCase();
    var password = document.getElementById("loginPassword").value;
    var btn      = document.getElementById("loginBtn");

    btn.textContent = "Signing in…";
    btn.disabled = true;

    try {
        var user = await Auth.login(email, password);
        Redirect.toDashboard(user.role);
    } catch(err) {
        showError(err.message);
        btn.textContent = "Sign In";
        btn.disabled = false;
    }
}

// ==================== SIGNUP ====================

async function handleSignup(event) {
    event.preventDefault();
    hideMessages();

    var name     = document.getElementById("signupName").value.trim();
    var email    = document.getElementById("signupEmail").value.trim().toLowerCase();
    var role     = document.getElementById("selectedRole").value;
    var password = document.getElementById("signupPassword").value;
    var confirm  = document.getElementById("confirmPassword").value;
    var dept     = document.getElementById("department").value;

    if (!role)                          { showError("Please select a role."); return; }
    if (role === "teacher" && !dept)    { showError("Please select a department."); return; }
    if (password !== confirm)           { showError("Passwords do not match."); return; }
    if (password.length < 6)            { showError("Password must be at least 6 characters."); return; }

    try {
        await Auth.signup({ name, email, password, role, department: dept || null });
        showSuccess("Account created! Please sign in.");
        document.getElementById("signupForm").reset();
        document.querySelectorAll(".role-card").forEach(function(c) { c.classList.remove("selected"); });
        document.getElementById("deptGroup").style.display = "none";
        setTimeout(function() { switchForm("login"); }, 1600);
    } catch(err) {
        showError(err.message);
    }
}

function logout() { Auth.logout(); }
