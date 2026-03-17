// ============================================================
// student.js  —  Student Dashboard
// ============================================================

var currentUser = null;

(async function init() {
    currentUser = await Auth.requireRole("student");
    if (!currentUser) return;

    document.getElementById("userName").textContent      = currentUser.name;
    document.getElementById("welcomeTitle").textContent  = "Welcome back, " + currentUser.name.split(" ")[0] + "!";

    loadData();
})();

// ==================== LOAD ====================

async function loadData() {
    try {
        var [teachers, schedules, stats] = await Promise.all([
            Teachers.list(),
            Schedules.list(),
            Stats.get()
        ]);

        document.getElementById("totalTeachers").textContent = stats.teachers;
        document.getElementById("totalClasses").textContent  = stats.schedules;
        document.getElementById("totalDepts").textContent    = stats.departments;

        renderTeachers(teachers, schedules);
        renderSchedules(schedules);

    } catch(err) {
        console.error("loadData:", err);
        showToast("Failed to load data. Is the server running?", "error");
    }
}

// ==================== TEACHER AVAILABILITY ====================

function renderTeachers(teachers, schedules) {
    var container = document.getElementById("teachersList");
    container.innerHTML = "";

    if (teachers.length === 0) {
        container.innerHTML =
            '<div class="empty-state">' +
                '<div class="empty-state-icon">👨‍🏫</div>' +
                '<p>No teachers registered yet.</p>' +
            '</div>';
        return;
    }

    var now         = new Date();
    var currentDay  = now.toLocaleDateString("en-US", { weekday: "long" });
    var currentTime = now.toTimeString().slice(0, 5);
    var availableCount = 0;

    teachers.forEach(function(teacher) {
        var todaySchedules = schedules.filter(function(s) {
            return s.teacher_id === teacher.id && s.day === currentDay;
        });

        var inClass = todaySchedules.find(function(s) {
            return currentTime >= s.start_time && currentTime <= s.end_time;
        });

        var status, statusClass;

        if (inClass) {
            status = "Teaching: " + inClass.subject;
            statusClass = "status-teaching";
        } else {
            var next = todaySchedules
                .filter(function(s) { return s.start_time > currentTime; })
                .sort(function(a, b) { return a.start_time.localeCompare(b.start_time); })[0];

            if (next) {
                status = "Next at " + next.start_time;
                statusClass = "status-busy";
            } else if (todaySchedules.length > 0) {
                status = "Done for today";
                statusClass = "status-available";
                availableCount++;
            } else {
                status = "Available";
                statusClass = "status-available";
                availableCount++;
            }
        }

        var item = document.createElement("div");
        item.className = "availability-item";
        item.innerHTML =
            '<div>' +
                '<div class="teacher-name">' + escapeHtml(teacher.name) + '</div>' +
                '<div class="subject"><span class="badge badge-dept">' + escapeHtml(teacher.department || "—") + '</span></div>' +
            '</div>' +
            '<span class="status-badge ' + statusClass + '">' + status + '</span>';
        container.appendChild(item);
    });

    document.getElementById("availableNow").textContent = availableCount;
}

// ==================== SCHEDULES ====================

function renderSchedules(schedules) {
    var container = document.getElementById("allSchedules");
    container.innerHTML = "";

    if (schedules.length === 0) {
        container.innerHTML =
            '<div class="empty-state" style="grid-column:1/-1;">' +
                '<div class="empty-state-icon">📅</div>' +
                '<p>No schedules available yet.</p>' +
            '</div>';
        return;
    }

    var dayOrder = ["Monday","Tuesday","Wednesday","Thursday","Friday"];
    var grouped = {};
    schedules.forEach(function(s) {
        if (!grouped[s.day]) grouped[s.day] = [];
        grouped[s.day].push(s);
    });

    dayOrder.forEach(function(day) {
        if (!grouped[day]) return;

        grouped[day].sort(function(a, b) { return a.start_time.localeCompare(b.start_time); });

        var card = document.createElement("div");
        card.className = "schedule-card";
        card.innerHTML = "<h4>" + day + "</h4>";

        grouped[day].forEach(function(s) {
            var item = document.createElement("div");
            item.style.cssText = "margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--border-light);";
            item.innerHTML =
                '<div class="schedule-time">🕐 ' + s.start_time + ' – ' + s.end_time + '</div>' +
                '<div class="schedule-info">' +
                    '<strong>' + escapeHtml(s.subject) + '</strong><br>' +
                    '👨‍🏫 ' + escapeHtml(s.teacher_name || "Unknown") + '<br>' +
                    '📍 ' + escapeHtml(s.room) +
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

// Auto-refresh teacher availability every minute
setInterval(loadData, 60000);
