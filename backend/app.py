from flask import Flask, request, jsonify
from flask_cors import CORS
import mysql.connector
import secrets
from functools import wraps

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

VALID_DEPARTMENTS = ['CAF', 'CCS', 'CHM', 'CCJE', 'COTED']

# ==================== DB ====================

def get_db():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="root123",
        database="dataBaseNiJt"
    )

# ==================== AUTH HELPERS ====================

def get_token():
    return request.headers.get("X-Session-Token")

def get_current_user():
    token = get_token()
    if not token:
        return None
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "SELECT id, name, email, role, department, student_id, phone, bio, photo "
        "FROM users WHERE session_token = %s", (token,)
    )
    user = cursor.fetchone()
    cursor.close()
    conn.close()
    return user

def require_auth(roles=None):
    """Decorator — optionally restrict to specific roles list."""
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            user = get_current_user()
            if not user:
                return jsonify({"error": "Unauthorized"}), 401
            if roles and user["role"] not in roles:
                return jsonify({"error": "Forbidden"}), 403
            return f(*args, **kwargs)
        return decorated
    return decorator

# ==================== AUTH ====================

@app.route("/auth/signup", methods=["POST"])
def signup():
    """
    POST { name, email, password, role, department? }
    Creates a new user account (admin / teacher / student).
    """
    data = request.json or {}
    name       = (data.get("name") or "").strip()
    email      = (data.get("email") or "").strip().lower()
    password   = data.get("password") or ""
    role       = data.get("role") or ""
    department = data.get("department") or None

    if not all([name, email, password, role]):
        return jsonify({"error": "name, email, password and role are required"}), 400

    if role not in ("admin", "teacher", "student"):
        return jsonify({"error": "Invalid role"}), 400

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400

    if role == "teacher" and not department:
        return jsonify({"error": "Department is required for teachers"}), 400

    if department and department not in VALID_DEPARTMENTS:
        return jsonify({"error": f"Invalid department. Must be one of {VALID_DEPARTMENTS}"}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT id FROM users WHERE email = %s", (email,))
    if cursor.fetchone():
        cursor.close()
        conn.close()
        return jsonify({"error": "An account with this email already exists"}), 409

    cursor.execute(
        "INSERT INTO users (name, email, password, role, department) VALUES (%s,%s,%s,%s,%s)",
        (name, email, password, role, department)
    )
    conn.commit()
    cursor.close()
    conn.close()

    return jsonify({"message": "Account created successfully"}), 201


@app.route("/auth/login", methods=["POST"])
def login():
    """
    POST { email, password }
    Returns full user object + session_token.
    """
    data = request.json or {}
    email    = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT * FROM users WHERE email = %s AND password = %s", (email, password))
    user = cursor.fetchone()

    if not user:
        cursor.close()
        conn.close()
        return jsonify({"error": "Invalid email or password"}), 401

    token = secrets.token_hex(32)
    cursor.execute("UPDATE users SET session_token = %s WHERE id = %s", (token, user["id"]))
    conn.commit()
    cursor.close()
    conn.close()

    return jsonify({
        "id":            user["id"],
        "name":          user["name"],
        "email":         user["email"],
        "role":          user["role"],
        "department":    user.get("department"),
        "student_id":    user.get("student_id"),
        "phone":         user.get("phone"),
        "bio":           user.get("bio"),
        "photo":         user.get("photo"),
        "session_token": token
    })


@app.route("/auth/logout", methods=["POST"])
def logout():
    """POST — invalidates the current session token."""
    token = get_token()
    if token:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("UPDATE users SET session_token = NULL WHERE session_token = %s", (token,))
        conn.commit()
        cursor.close()
        conn.close()
    return jsonify({"message": "Logged out"})


@app.route("/auth/me", methods=["GET"])
def me():
    """
    GET — returns the currently logged-in user from the session token.
    Used by dashboards to restore session on page load.
    """
    user = get_current_user()
    if not user:
        return jsonify({"error": "Not authenticated"}), 401
    return jsonify(user)

# ==================== PROFILE ====================

@app.route("/profile", methods=["PUT"])
@require_auth()
def update_profile():
    """
    PUT { name?, phone?, bio?, photo? }
    Updates the current user's own profile.
    """
    user = get_current_user()
    data = request.json or {}

    fields, values = [], []
    for key in ("name", "phone", "bio", "photo"):
        if key in data:
            fields.append(f"{key} = %s")
            values.append(data[key])

    if not fields:
        return jsonify({"error": "No fields to update"}), 400

    values.append(user["id"])
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(f"UPDATE users SET {', '.join(fields)} WHERE id = %s", values)
    conn.commit()
    cursor.close()
    conn.close()
    return jsonify({"message": "Profile updated"})

# ==================== STATS ====================

@app.route("/stats", methods=["GET"])
@require_auth(["admin", "student"])
def get_stats():
    """
    Returns dashboard counts.
    Admin gets teachers / students / schedules.
    Student gets teachers / classes / departments.
    """
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM users WHERE role='teacher'")
    teachers = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM schedules")
    schedules = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE role='student'")
    students = cursor.fetchone()[0]

    cursor.execute(
        f"SELECT COUNT(DISTINCT department) FROM users "
        f"WHERE role='teacher' AND department IN ({','.join(['%s']*len(VALID_DEPARTMENTS))})",
        VALID_DEPARTMENTS
    )
    depts = cursor.fetchone()[0]

    cursor.close()
    conn.close()

    return jsonify({
        "teachers":    teachers,
        "students":    students,
        "schedules":   schedules,
        "departments": depts
    })

# ==================== TEACHERS ====================

@app.route("/teachers", methods=["GET"])
@require_auth()
def get_teachers():
    """
    GET — returns all teachers.
    Students see teachers from valid departments only.
    Admin sees all.
    """
    user = get_current_user()
    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    if user["role"] == "student":
        placeholders = ",".join(["%s"] * len(VALID_DEPARTMENTS))
        cursor.execute(
            f"SELECT id, name, email, department, created_at FROM users "
            f"WHERE role='teacher' AND department IN ({placeholders}) ORDER BY name",
            VALID_DEPARTMENTS
        )
    else:
        cursor.execute(
            "SELECT id, name, email, department, created_at FROM users "
            "WHERE role='teacher' ORDER BY created_at DESC"
        )

    teachers = cursor.fetchall()
    cursor.close()
    conn.close()
    return jsonify(teachers)


@app.route("/teachers/dropdown", methods=["GET"])
@require_auth(["admin"])
def teacher_dropdown():
    """Minimal list for schedule form <select>."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "SELECT id, name, department FROM users WHERE role='teacher' ORDER BY name"
    )
    teachers = cursor.fetchall()
    cursor.close()
    conn.close()
    return jsonify(teachers)


@app.route("/teachers", methods=["POST"])
@require_auth(["admin"])
def add_teacher():
    """POST { name, email, department, password }"""
    data = request.json or {}
    name       = (data.get("name") or "").strip()
    email      = (data.get("email") or "").strip().lower()
    department = data.get("department") or ""
    password   = data.get("password") or ""

    if not all([name, email, department, password]):
        return jsonify({"error": "name, email, department and password are required"}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT id FROM users WHERE email = %s", (email,))
    if cursor.fetchone():
        cursor.close(); conn.close()
        return jsonify({"error": "Email already exists"}), 409

    cursor.execute(
        "INSERT INTO users (name, email, role, department, password) VALUES (%s,%s,'teacher',%s,%s)",
        (name, email, department, password)
    )
    conn.commit()
    new_id = cursor.lastrowid
    cursor.close(); conn.close()
    return jsonify({"message": "Teacher added", "id": new_id}), 201


@app.route("/teachers/<int:id>", methods=["PUT"])
@require_auth(["admin"])
def update_teacher(id):
    """PUT { name?, email?, department?, password? }"""
    data = request.json or {}
    fields, values = [], []
    for key in ("name", "email", "department", "password"):
        if data.get(key):
            fields.append(f"{key} = %s")
            values.append(data[key].strip().lower() if key == "email" else data[key])
    if not fields:
        return jsonify({"error": "No fields to update"}), 400
    values.append(id)
    conn = get_db(); cursor = conn.cursor()
    cursor.execute(f"UPDATE users SET {', '.join(fields)} WHERE id=%s AND role='teacher'", values)
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Teacher updated"})


@app.route("/teachers/<int:id>", methods=["DELETE"])
@require_auth(["admin"])
def delete_teacher(id):
    conn = get_db(); cursor = conn.cursor()
    cursor.execute("DELETE FROM schedules WHERE teacher_id = %s", (id,))
    cursor.execute("DELETE FROM users WHERE id=%s AND role='teacher'", (id,))
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Teacher deleted"})

# ==================== STUDENTS ====================

@app.route("/students", methods=["GET"])
@require_auth(["admin"])
def get_students():
    conn = get_db(); cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "SELECT id, name, email, student_id, department, created_at "
        "FROM users WHERE role='student' ORDER BY created_at DESC"
    )
    students = cursor.fetchall()
    cursor.close(); conn.close()
    return jsonify(students)


@app.route("/students", methods=["POST"])
@require_auth(["admin"])
def add_student():
    """POST { name, email, student_id?, department, password }"""
    data = request.json or {}
    name       = (data.get("name") or "").strip()
    email      = (data.get("email") or "").strip().lower()
    student_id = (data.get("student_id") or "").strip()
    department = data.get("department") or ""
    password   = data.get("password") or ""

    if not all([name, email, department, password]):
        return jsonify({"error": "name, email, department and password are required"}), 400

    conn = get_db(); cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT id FROM users WHERE email=%s", (email,))
    if cursor.fetchone():
        cursor.close(); conn.close()
        return jsonify({"error": "Email already exists"}), 409

    cursor.execute(
        "INSERT INTO users (name, email, role, student_id, department, password) "
        "VALUES (%s,%s,'student',%s,%s,%s)",
        (name, email, student_id, department, password)
    )
    conn.commit()
    new_id = cursor.lastrowid
    cursor.close(); conn.close()
    return jsonify({"message": "Student added", "id": new_id}), 201


@app.route("/students/<int:id>", methods=["PUT"])
@require_auth(["admin"])
def update_student(id):
    data = request.json or {}
    fields, values = [], []
    for key in ("name", "email", "student_id", "department", "password"):
        if data.get(key):
            fields.append(f"{key} = %s")
            values.append(data[key].strip().lower() if key == "email" else data[key])
    if not fields:
        return jsonify({"error": "No fields to update"}), 400
    values.append(id)
    conn = get_db(); cursor = conn.cursor()
    cursor.execute(f"UPDATE users SET {', '.join(fields)} WHERE id=%s AND role='student'", values)
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Student updated"})


@app.route("/students/<int:id>", methods=["DELETE"])
@require_auth(["admin"])
def delete_student(id):
    conn = get_db(); cursor = conn.cursor()
    cursor.execute("DELETE FROM users WHERE id=%s AND role='student'", (id,))
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Student deleted"})

# ==================== SCHEDULES ====================

@app.route("/schedules", methods=["GET"])
@require_auth()
def get_schedules():
    """
    Admin  → all schedules.
    Teacher → only their own schedules (filter by teacher_id from token).
    Student → all schedules (read-only view).
    """
    user = get_current_user()
    conn = get_db(); cursor = conn.cursor(dictionary=True)

    if user["role"] == "teacher":
        cursor.execute(
            "SELECT s.id, s.teacher_id, u.name AS teacher_name, u.department, "
            "s.subject, s.day, s.start_time, s.end_time, s.room "
            "FROM schedules s JOIN users u ON s.teacher_id = u.id "
            "WHERE s.teacher_id = %s ORDER BY FIELD(s.day,'Monday','Tuesday','Wednesday','Thursday','Friday'), s.start_time",
            (user["id"],)
        )
    else:
        cursor.execute(
            "SELECT s.id, s.teacher_id, u.name AS teacher_name, u.department, "
            "s.subject, s.day, s.start_time, s.end_time, s.room "
            "FROM schedules s JOIN users u ON s.teacher_id = u.id "
            "ORDER BY FIELD(s.day,'Monday','Tuesday','Wednesday','Thursday','Friday'), s.start_time"
        )

    schedules = cursor.fetchall()

    # Convert timedelta → "HH:MM" string (MySQL TIME returns timedelta in Python)
    for s in schedules:
        for key in ("start_time", "end_time"):
            val = s[key]
            if hasattr(val, "seconds"):
                total = int(val.total_seconds())
                h, m = divmod(total // 60, 60)
                s[key] = f"{h:02d}:{m:02d}"

    cursor.close(); conn.close()
    return jsonify(schedules)


@app.route("/schedules", methods=["POST"])
@require_auth(["admin", "teacher"])
def add_schedule():
    """
    Admin  POST { teacher_id, subject, day, start_time, end_time, room }
    Teacher POST { subject, day, start_time, end_time, room }
           teacher_id is taken automatically from the session token.
    """
    user = get_current_user()
    data = request.json or {}

    teacher_id = user["id"] if user["role"] == "teacher" else data.get("teacher_id")
    subject    = (data.get("subject") or "").strip()
    day        = data.get("day") or ""
    start_time = data.get("start_time") or ""
    end_time   = data.get("end_time") or ""
    room       = (data.get("room") or "").strip()

    if not all([teacher_id, subject, day, start_time, end_time, room]):
        return jsonify({"error": "All fields are required"}), 400

    if start_time >= end_time:
        return jsonify({"error": "End time must be after start time"}), 400

    # Conflict check for the same teacher
    conn = get_db(); cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "SELECT id FROM schedules WHERE teacher_id=%s AND day=%s AND ("
        "  (start_time <= %s AND end_time > %s) OR"
        "  (start_time < %s AND end_time >= %s) OR"
        "  (start_time >= %s AND end_time <= %s)"
        ")",
        (teacher_id, day,
         start_time, start_time,
         end_time,   end_time,
         start_time, end_time)
    )
    if cursor.fetchone():
        cursor.close(); conn.close()
        return jsonify({"error": "Time conflict: teacher already has a class in this slot"}), 409

    cursor.execute(
        "INSERT INTO schedules (teacher_id, subject, day, start_time, end_time, room) "
        "VALUES (%s,%s,%s,%s,%s,%s)",
        (teacher_id, subject, day, start_time, end_time, room)
    )
    conn.commit()
    new_id = cursor.lastrowid
    cursor.close(); conn.close()
    return jsonify({"message": "Schedule added", "id": new_id}), 201


@app.route("/schedules/<int:id>", methods=["PUT"])
@require_auth(["admin", "teacher"])
def update_schedule(id):
    """
    Admin can update any schedule.
    Teacher can only update their own.
    """
    user = get_current_user()
    data = request.json or {}

    conn = get_db(); cursor = conn.cursor(dictionary=True)

    # Ownership check for teachers
    if user["role"] == "teacher":
        cursor.execute("SELECT teacher_id FROM schedules WHERE id=%s", (id,))
        row = cursor.fetchone()
        if not row or row["teacher_id"] != user["id"]:
            cursor.close(); conn.close()
            return jsonify({"error": "Forbidden"}), 403

    start_time = data.get("start_time")
    end_time   = data.get("end_time")
    if start_time and end_time and start_time >= end_time:
        cursor.close(); conn.close()
        return jsonify({"error": "End time must be after start time"}), 400

    fields, values = [], []
    for key in ("teacher_id", "subject", "day", "start_time", "end_time", "room"):
        if key in data:
            fields.append(f"{key} = %s")
            values.append(data[key])

    if not fields:
        cursor.close(); conn.close()
        return jsonify({"error": "No fields to update"}), 400

    values.append(id)
    cursor.execute(f"UPDATE schedules SET {', '.join(fields)} WHERE id=%s", values)
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Schedule updated"})


@app.route("/schedules/<int:id>", methods=["DELETE"])
@require_auth(["admin", "teacher"])
def delete_schedule(id):
    """Admin can delete any; teacher can only delete their own."""
    user = get_current_user()
    conn = get_db(); cursor = conn.cursor(dictionary=True)

    if user["role"] == "teacher":
        cursor.execute("SELECT teacher_id FROM schedules WHERE id=%s", (id,))
        row = cursor.fetchone()
        if not row or row["teacher_id"] != user["id"]:
            cursor.close(); conn.close()
            return jsonify({"error": "Forbidden"}), 403

    cursor.execute("DELETE FROM schedules WHERE id=%s", (id,))
    conn.commit(); cursor.close(); conn.close()
    return jsonify({"message": "Schedule deleted"})

# ==================== RUN ====================

if __name__ == "__main__":
    app.run(debug=True)