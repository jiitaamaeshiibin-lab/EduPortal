// ============================================================
// admin.js  —  Admin Dashboard
// ============================================================

var currentUser = null;

(async function init() {
    currentUser = await Auth.requireRole("admin");
    if (!currentUser) return;

    document.getElementById("userName").textContent     = currentUser.name;
    document.getElementById("welcomeTitle").textContent = "Welcome back, " + currentUser.name.split(" ")[0] + "!";

    if (currentUser.photo) {
        document.getElementById("userAvatar").innerHTML =
            '<img src="' + currentUser.photo + '" style="width:40px;height:40px;border-radius:50%;object-fit:cover;">';
    }

    loadStats();
    loadTeachers();
    loadStudents();
    loadSchedules();
})();

// ==================== PROFILE ====================

function openProfile() {
    document.getElementById("profileName").value  = currentUser.name  || "";
    document.getElementById("profileEmail").value = currentUser.email || "";
    document.getElementById("profilePhone").value = currentUser.phone || "";
    document.getElementById("profileBio").value   = currentUser.bio   || "";

    var img  = document.getElementById("profilePhoto");
    var phld = document.getElementById("profilePhotoPlaceholder");

    if (currentUser.photo) {
        img.src = currentUser.photo;
        img.style.display   = "block";
        phld.style.display  = "none";
    } else {
        img.style.display   = "none";
        phld.style.display  = "flex";
        phld.textContent    = "👑";
    }

    document.getElementById("profileSidebar").style.display = "block";
    document.getElementById("profileOverlay").style.display = "block";
    document.body.style.overflow = "hidden";
}

function closeProfile() {
    document.getElementById("profileSidebar").style.display = "none";
    document.getElementById("profileOverlay").style.display = "none";
    document.body.style.overflow = "auto";
}

function handlePhotoUpload(event) {
    var file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { showToast("Please select an image file.", "error"); return; }
    if (file.size > 2 * 1024 * 1024)    { showToast("Image must be less than 2 MB.", "error");  return; }

    var reader = new FileReader();
    reader.onload = function(e) {
        currentUser.tempPhoto = e.target.result;
        var img = document.getElementById("profilePhoto");
        img.src = e.target.result;
        img.style.display = "block";
        document.getElementById("profilePhotoPlaceholder").style.display = "none";
    };
    reader.readAsDataURL(file);
}

async function saveProfile(event) {
    event.preventDefault();
    var payload = {
        name:  document.getElementById("profileName").value.trim(),
        phone: document.getElementById("profilePhone").value.trim(),
        bio:   document.getElementById("profileBio").value.trim()
    };
    if (currentUser.tempPhoto) payload.photo = currentUser.tempPhoto;

    try {
        await Profile.update(payload);
        Object.assign(currentUser, payload);
        if (currentUser.tempPhoto) { currentUser.photo = currentUser.tempPhoto; delete currentUser.tempPhoto; }
        sessionStorage.setItem("currentUser", JSON.stringify(currentUser));
        document.getElementById("userName").textContent = currentUser.name;
        showToast("Profile updated successfully!");
        closeProfile();
    } catch(err) {
        showToast("Error: " + err.message, "error");
    }
}

// ==================== STATS ====================

async function loadStats() {
    try {
        var s = await Stats.get();
        animateCount("totalTeachers",  s.teachers);
        animateCount("totalStudents",  s.students);
        animateCount("totalSchedules", s.schedules);
    } catch(err) { console.error("loadStats:", err); }
}

function animateCount(id, target) {
    var el = document.getElementById(id);
    if (!el) return;
    var current = 0;
    var step = Math.ceil(target / 20);
    var timer = setInterval(function() {
        current += step;
        if (current >= target) { current = target; clearInterval(timer); }
        el.textContent = current;
    }, 50);
}

// ==================== TEACHERS ====================

async function loadTeachers() {
    try {
        var teachers = await Teachers.list();
        var tbody    = document.getElementById("teacherTableBody");

        if (teachers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--text-light);">No teachers yet.</td></tr>';
            return;
        }

        tbody.innerHTML = teachers.map(function(t) {
            return '<tr>' +
                '<td><strong>' + escapeHtml(t.name) + '</strong></td>' +
                '<td style="color:var(--text-muted);">' + escapeHtml(t.email) + '</td>' +
                '<td><span class="badge badge-dept">' + escapeHtml(t.department || "—") + '</span></td>' +
                '<td style="color:var(--text-light);font-size:13px;">' + formatDate(t.created_at) + '</td>' +
                '<td>' +
                    '<button class="action-btn edit-btn" onclick="editTeacher(' + t.id + ')">✏️ Edit</button>' +
                    '<button class="action-btn delete-btn" onclick="deleteUser(' + t.id + ', \'teacher\')">🗑 Delete</button>' +
                '</td>' +
            '</tr>';
        }).join("");
    } catch(err) { console.error("loadTeachers:", err); }
}

// ==================== STUDENTS ====================

async function loadStudents() {
    try {
        var students = await Students.list();
        var tbody    = document.getElementById("studentTableBody");

        if (students.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--text-light);">No students yet.</td></tr>';
            return;
        }

        tbody.innerHTML = students.map(function(s) {
            return '<tr>' +
                '<td><strong>' + escapeHtml(s.name) + '</strong></td>' +
                '<td style="color:var(--text-muted);">' + escapeHtml(s.email) + '</td>' +
                '<td style="font-family:monospace;font-size:13px;">' + escapeHtml(s.student_id || "—") + '</td>' +
                '<td><span class="badge badge-dept">' + escapeHtml(s.department || "—") + '</span></td>' +
                '<td>' +
                    '<button class="action-btn edit-btn" onclick="editStudent(' + s.id + ')">✏️ Edit</button>' +
                    '<button class="action-btn delete-btn" onclick="deleteUser(' + s.id + ', \'student\')">🗑 Delete</button>' +
                '</td>' +
            '</tr>';
        }).join("");
    } catch(err) { console.error("loadStudents:", err); }
}

// ==================== SCHEDULES ====================

async function loadSchedules() {
    try {
        var schedules = await Schedules.list();
        var tbody     = document.getElementById("scheduleTableBody");

        if (schedules.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-light);">No schedules yet.</td></tr>';
            return;
        }

        tbody.innerHTML = schedules.map(function(s) {
            return '<tr>' +
                '<td><strong>' + escapeHtml(s.teacher_name) + '</strong></td>' +
                '<td>' + escapeHtml(s.subject) + '</td>' +
                '<td><span class="badge badge-dept">' + escapeHtml(s.day) + '</span></td>' +
                '<td style="font-size:13px;color:var(--text-muted);">' + s.start_time + ' – ' + s.end_time + '</td>' +
                '<td>' + escapeHtml(s.room) + '</td>' +
                '<td>' +
                    '<button class="action-btn edit-btn" onclick="editSchedule(' + s.id + ')">✏️ Edit</button>' +
                    '<button class="action-btn delete-btn" onclick="deleteSchedule(' + s.id + ')">🗑 Delete</button>' +
                '</td>' +
            '</tr>';
        }).join("");
    } catch(err) { console.error("loadSchedules:", err); }
}

async function populateTeacherDropdown() {
    try {
        var teachers = await Teachers.dropdown();
        var select   = document.getElementById("scheduleTeacher");
        select.innerHTML = '<option value="">Select Teacher</option>' +
            teachers.map(function(t) {
                return '<option value="' + t.id + '">' + escapeHtml(t.name) + ' (' + escapeHtml(t.department) + ')</option>';
            }).join("");
    } catch(err) { console.error("populateTeacherDropdown:", err); }
}

// ==================== MODAL HELPERS ====================

function openTeacherModal() {
    document.getElementById("teacherModal").style.display = "flex";
    document.getElementById("teacherForm").reset();
    document.getElementById("teacherId").value = "";
    document.getElementById("teacherModalTitle").textContent = "Add Teacher";
    document.getElementById("teacherPassword").required = true;
}
function closeTeacherModal() { document.getElementById("teacherModal").style.display = "none"; }

function openStudentModal() {
    document.getElementById("studentModal").style.display = "flex";
    document.getElementById("studentForm").reset();
    document.getElementById("studentId").value = "";
    document.getElementById("studentModalTitle").textContent = "Add Student";
    document.getElementById("studentPassword").required = true;
}
function closeStudentModal() { document.getElementById("studentModal").style.display = "none"; }

function openScheduleModal() {
    document.getElementById("scheduleModal").style.display = "flex";
    document.getElementById("scheduleForm").reset();
    document.getElementById("scheduleId").value = "";
    document.getElementById("scheduleModalTitle").textContent = "Add Schedule";
    populateTeacherDropdown();
}
function closeScheduleModal() { document.getElementById("scheduleModal").style.display = "none"; }

// ==================== SAVE ====================

async function saveTeacher(event) {
    event.preventDefault();
    var id      = document.getElementById("teacherId").value;
    var payload = {
        name:       document.getElementById("teacherName").value.trim(),
        email:      document.getElementById("teacherEmail").value.trim(),
        department: document.getElementById("teacherDept").value,
        password:   document.getElementById("teacherPassword").value
    };
    if (!payload.password) delete payload.password;
    try {
        id ? await Teachers.update(id, payload) : await Teachers.add(payload);
        closeTeacherModal();
        loadTeachers(); loadStats();
        showToast(id ? "Teacher updated!" : "Teacher added!");
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

async function saveStudent(event) {
    event.preventDefault();
    var id      = document.getElementById("studentId").value;
    var payload = {
        name:       document.getElementById("studentName").value.trim(),
        email:      document.getElementById("studentEmail").value.trim(),
        student_id: document.getElementById("studentIdNumber").value.trim(),
        department: document.getElementById("studentDept").value,
        password:   document.getElementById("studentPassword").value
    };
    if (!payload.password) delete payload.password;
    try {
        id ? await Students.update(id, payload) : await Students.add(payload);
        closeStudentModal();
        loadStudents(); loadStats();
        showToast(id ? "Student updated!" : "Student added!");
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

async function saveSchedule(event) {
    event.preventDefault();
    var id      = document.getElementById("scheduleId").value;
    var payload = {
        teacher_id: document.getElementById("scheduleTeacher").value,
        subject:    document.getElementById("scheduleSubject").value.trim(),
        day:        document.getElementById("scheduleDay").value,
        room:       document.getElementById("scheduleRoom").value.trim(),
        start_time: document.getElementById("scheduleStart").value,
        end_time:   document.getElementById("scheduleEnd").value
    };
    try {
        id ? await Schedules.update(id, payload) : await Schedules.add(payload);
        closeScheduleModal();
        loadSchedules(); loadStats();
        showToast(id ? "Schedule updated!" : "Schedule added!");
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

// ==================== EDIT ====================

async function editTeacher(id) {
    try {
        var teachers = await Teachers.list();
        var t = teachers.find(function(x) { return x.id === id; });
        if (!t) return;
        document.getElementById("teacherId").value               = t.id;
        document.getElementById("teacherName").value             = t.name;
        document.getElementById("teacherEmail").value            = t.email;
        document.getElementById("teacherDept").value             = t.department;
        document.getElementById("teacherPassword").required      = false;
        document.getElementById("teacherModalTitle").textContent = "Edit Teacher";
        document.getElementById("teacherModal").style.display    = "flex";
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

async function editStudent(id) {
    try {
        var students = await Students.list();
        var s = students.find(function(x) { return x.id === id; });
        if (!s) return;
        document.getElementById("studentId").value               = s.id;
        document.getElementById("studentName").value             = s.name;
        document.getElementById("studentEmail").value            = s.email;
        document.getElementById("studentIdNumber").value         = s.student_id || "";
        document.getElementById("studentDept").value             = s.department;
        document.getElementById("studentPassword").required      = false;
        document.getElementById("studentModalTitle").textContent = "Edit Student";
        document.getElementById("studentModal").style.display    = "flex";
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

async function editSchedule(id) {
    try {
        var schedules = await Schedules.list();
        var s = schedules.find(function(x) { return x.id === id; });
        if (!s) return;
        await populateTeacherDropdown();
        document.getElementById("scheduleId").value               = s.id;
        document.getElementById("scheduleTeacher").value          = s.teacher_id;
        document.getElementById("scheduleSubject").value          = s.subject;
        document.getElementById("scheduleDay").value              = s.day;
        document.getElementById("scheduleRoom").value             = s.room;
        document.getElementById("scheduleStart").value            = s.start_time;
        document.getElementById("scheduleEnd").value              = s.end_time;
        document.getElementById("scheduleModalTitle").textContent = "Edit Schedule";
        document.getElementById("scheduleModal").style.display    = "flex";
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

// ==================== DELETE ====================

async function deleteUser(id, type) {
    if (!confirm("Delete this " + type + "? This cannot be undone.")) return;
    try {
        if (type === "teacher") {
            await Teachers.remove(id);
            loadTeachers(); loadSchedules();
        } else {
            await Students.remove(id);
            loadStudents();
        }
        loadStats();
        showToast(type.charAt(0).toUpperCase() + type.slice(1) + " deleted.");
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

async function deleteSchedule(id) {
    if (!confirm("Delete this schedule?")) return;
    try {
        await Schedules.remove(id);
        loadSchedules(); loadStats();
        showToast("Schedule deleted.");
    } catch(err) { showToast("Error: " + err.message, "error"); }
}

// ==================== UTILS ====================

function logout() { Auth.logout(); }

function escapeHtml(text) {
    if (!text) return "";
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateStr) {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-US", { year:"numeric", month:"short", day:"numeric" });
}

// Close modal on backdrop click
window.onclick = function(event) {
    if (event.target.classList.contains("modal")) {
        event.target.style.display = "none";
    }
};
