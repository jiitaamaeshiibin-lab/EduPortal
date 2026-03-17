// ============================================================
// teacher.js  —  Teacher Dashboard
// ============================================================

var currentUser = null;

(async function init() {
    currentUser = await Auth.requireRole("teacher");
    if (!currentUser) return;

    document.getElementById("userName").textContent      = currentUser.name;
    document.getElementById("userDept").textContent      = currentUser.department || "No Department";
    document.getElementById("welcomeTitle").textContent  = "Welcome back, " + currentUser.name.split(" ")[0] + "!";
    document.getElementById("deptName").textContent      = currentUser.department || "—";

    loadSchedule();
})();

// ==================== FORM TOGGLE ====================

function showAddScheduleForm() {
    var form = document.getElementById("addScheduleForm");
    if (form) {
        form.style.display = "block";
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function hideAddScheduleForm() {
    var form = document.getElementById("addScheduleForm");
    if (form) form.style.display = "none";
    var formEl = document.getElementById("scheduleForm");
    if (formEl) formEl.reset();
}

// ==================== ADD SCHEDULE ====================

async function handleAddSchedule(event) {
    event.preventDefault();

    var payload = {
        subject:    document.getElementById("scheduleSubject").value.trim(),
        day:        document.getElementById("scheduleDay").value,
        start_time: document.getElementById("startTime").value,
        end_time:   document.getElementById("endTime").value,
        room:       document.getElementById("scheduleRoom").value.trim()
    };

    if (!payload.subject || !payload.day || !payload.start_time || !payload.end_time || !payload.room) {
        showToast("Please fill in all fields.", "error");
        return false;
    }

    if (payload.start_time >= payload.end_time) {
        showToast("End time must be after start time.", "error");
        return false;
    }

    try {
        await Schedules.add(payload);
        hideAddScheduleForm();
        loadSchedule();
        showToast("Schedule added successfully!");
    } catch(err) {
        showToast("Error: " + err.message, "error");
    }

    return false;
}

async function deleteSchedule(id) {
    if (!confirm("Delete this schedule?")) return;
    try {
        await Schedules.remove(id);
        loadSchedule();
        showToast("Schedule deleted.");
    } catch(err) {
        showToast("Error: " + err.message, "error");
    }
}

// ==================== LOAD & DISPLAY ====================

async function loadSchedule() {
    try {
        var schedules = await Schedules.list();

        // Stats
        var uniqueSubjects = [];
        var totalMs = 0;

        schedules.forEach(function(s) {
            if (uniqueSubjects.indexOf(s.subject) === -1) uniqueSubjects.push(s.subject);
            var start = parseTime(s.start_time);
            var end   = parseTime(s.end_time);
            totalMs += end - start;
        });

        document.getElementById("weeklyClasses").textContent  = schedules.length;
        document.getElementById("subjectsCount").textContent  = uniqueSubjects.length;
        document.getElementById("teachingHours").textContent  = (totalMs / 3600000).toFixed(1) + "h";

        renderSchedule(schedules);

    } catch(err) { console.error("loadSchedule:", err); }
}

function parseTime(timeStr) {
    var parts = timeStr.split(":");
    var d = new Date();
    d.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
    return d;
}

function renderSchedule(schedules) {
    var container = document.getElementById("scheduleContainer");
    container.innerHTML = "";

    if (schedules.length === 0) {
        container.innerHTML =
            '<div class="empty-state" style="grid-column:1/-1;">' +
                '<div class="empty-state-icon">📅</div>' +
                '<p>No schedules yet. Click "Add Schedule" to get started.</p>' +
            '</div>';
        return;
    }

    var dayOrder = ["Monday","Tuesday","Wednesday","Thursday","Friday"];
    schedules.sort(function(a, b) {
        var d = dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day);
        return d !== 0 ? d : a.start_time.localeCompare(b.start_time);
    });

    var grouped = {};
    schedules.forEach(function(s) {
        if (!grouped[s.day]) grouped[s.day] = [];
        grouped[s.day].push(s);
    });

    dayOrder.forEach(function(day) {
        if (!grouped[day]) return;

        var card = document.createElement("div");
        card.className = "schedule-card";
        card.innerHTML = "<h4>" + day + "</h4>";

        grouped[day].forEach(function(s) {
            var item = document.createElement("div");
            item.className = "sched-item";
            item.innerHTML =
                '<div class="sched-item-info">' +
                    '<strong>' + escapeHtml(s.subject) + '</strong>' +
                    '<span>📍 ' + escapeHtml(s.room) + '</span>' +
                '</div>' +
                '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">' +
                    '<span class="sched-time">🕐 ' + s.start_time + ' – ' + s.end_time + '</span>' +
                    '<button class="action-btn delete-btn" onclick="deleteSchedule(' + s.id + ')" style="padding:5px 10px;font-size:12px;">🗑</button>' +
                '</div>';
            card.appendChild(item);
        });

        container.appendChild(card);
    });
}

// ==================== UTILS ====================

function logout() { Auth.logout(); }

function escapeHtml(text) {
    if (!text) return "";
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}
