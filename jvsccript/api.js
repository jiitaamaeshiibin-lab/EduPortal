// ============================================================
// api.js  —  EduPortal API Client
// Include BEFORE any dashboard JS on every page.
// ============================================================

var API_BASE = "http://localhost:5000";

// ==================== FETCH HELPER ====================

async function apiFetch(method, path, body) {
    var token = sessionStorage.getItem("session_token");

    var options = {
        method: method,
        headers: { "Content-Type": "application/json" }
    };

    if (token) options.headers["X-Session-Token"] = token;
    if (body)  options.body = JSON.stringify(body);

    var res  = await fetch(API_BASE + path, options);
    var data = await res.json();

    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
}

// ==================== AUTH ====================

var Auth = {

    signup: function(payload) {
        return apiFetch("POST", "/auth/signup", payload);
    },

    login: async function(email, password) {
        var user = await apiFetch("POST", "/auth/login", { email, password });
        sessionStorage.setItem("session_token", user.session_token);
        var safe = Object.assign({}, user);
        delete safe.session_token;
        sessionStorage.setItem("currentUser", JSON.stringify(safe));
        return user;
    },

    logout: async function() {
        try { await apiFetch("POST", "/auth/logout"); } catch(e) {}
        sessionStorage.removeItem("session_token");
        sessionStorage.removeItem("currentUser");
        window.location.replace("log.html");
    },

    currentUser: function() {
        var raw = sessionStorage.getItem("currentUser");
        return raw ? JSON.parse(raw) : null;
    },

    getMe: async function() {
        try {
            var user = await apiFetch("GET", "/auth/me");
            sessionStorage.setItem("currentUser", JSON.stringify(user));
            return user;
        } catch(e) { return null; }
    },

    requireRole: async function(role) {
        var user = await Auth.getMe();
        if (!user) { window.location.replace("log.html"); return null; }
        if (user.role !== role) { Redirect.toDashboard(user.role); return null; }
        return user;
    }
};

// ==================== REDIRECT ====================

var Redirect = {
    PATHS: {
        admin:   "admin.html",
        teacher: "teacher.html",
        student: "student.html"
    },
    toDashboard: function(role) {
        var path = this.PATHS[role];
        if (path) window.location.replace(path);
    }
};

// ==================== PROFILE ====================

var Profile = {
    update: function(payload) { return apiFetch("PUT", "/profile", payload); }
};

// ==================== STATS ====================

var Stats = {
    get: function() { return apiFetch("GET", "/stats"); }
};

// ==================== TEACHERS ====================

var Teachers = {
    list:     function()          { return apiFetch("GET",    "/teachers"); },
    dropdown: function()          { return apiFetch("GET",    "/teachers/dropdown"); },
    add:      function(payload)   { return apiFetch("POST",   "/teachers", payload); },
    update:   function(id, p)     { return apiFetch("PUT",    "/teachers/" + id, p); },
    remove:   function(id)        { return apiFetch("DELETE", "/teachers/" + id); }
};

// ==================== STUDENTS ====================

var Students = {
    list:   function()        { return apiFetch("GET",    "/students"); },
    add:    function(payload) { return apiFetch("POST",   "/students", payload); },
    update: function(id, p)   { return apiFetch("PUT",    "/students/" + id, p); },
    remove: function(id)      { return apiFetch("DELETE", "/students/" + id); }
};

// ==================== SCHEDULES ====================

var Schedules = {
    list:   function()        { return apiFetch("GET",    "/schedules"); },
    add:    function(payload) { return apiFetch("POST",   "/schedules", payload); },
    update: function(id, p)   { return apiFetch("PUT",    "/schedules/" + id, p); },
    remove: function(id)      { return apiFetch("DELETE", "/schedules/" + id); }
};

// ==================== TOAST HELPER ====================

function showToast(message, type) {
    var container = document.getElementById("toastContainer");
    if (!container) return;

    var toast = document.createElement("div");
    toast.className = "toast toast-" + (type || "success");
    toast.innerHTML =
        "<span>" + (type === "error" ? "❌" : "✅") + "</span>" +
        "<span>" + message + "</span>";

    container.appendChild(toast);
    setTimeout(function() {
        toast.style.animation = "toastOut .3s ease forwards";
        setTimeout(function() { toast.remove(); }, 300);
    }, 3500);
}
