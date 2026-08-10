"""
=======================================================================
  PROJECT GLOBALERP -- LOCUST LOAD TEST SUITE

  Target : http://localhost:5001
  Auth   : JWT via POST /api/login  (cookie-based)

  Usage  :
    locust -f locustfile.py
    locust -f locustfile.py --headless -u 50 -r 5 --run-time 60s
    locust -f locustfile.py --host http://localhost:5001
=======================================================================
"""

import json
import random
import string
from locust import HttpUser, TaskSet, task, between, events


# ─────────────────────────────────────────────────────────────────────────────
# CONFIG — edit credentials to match a real test account in your DB
# ─────────────────────────────────────────────────────────────────────────────

TEST_USER_EMAIL    = "test@example.com"     # ← Real seed user (dept-admin)
TEST_USER_PASSWORD = "123456"               # ← Real seed password

# A vendor request-id that exists in your DB (for vendor registration reads)
SAMPLE_REQUEST_ID  = "req-test-001"        # ← placeholder for vendor requestId

# A known employee empNo that exists (for employee read tests)
SAMPLE_EMP_NO      = "EMP001"              # ← Seeded empNo

# A known user_id for chat session listing
SAMPLE_USER_ID     = 1                     # ← Seeded user_id

# ── Export / EXIM department credentials ────────────────────────────────────
# Must be a user whose department_id = "dept-export" in the DB
EXIM_USER_EMAIL    = "export@example.com"  # ← Seeded EXIM user
EXIM_USER_PASSWORD = "123456"              # ← Seeded EXIM password

# A known export vendor submission ID (for read/patch tests)
SAMPLE_EXPORT_SUBMISSION_ID = "sub-export-001"

# A known export vendor ID in the master table
SAMPLE_EXPORT_VENDOR_ID     = "vendor-export-001"

# A known vendor email in the export table
SAMPLE_EXPORT_VENDOR_EMAIL  = "candidate1@example.com"

# A known inquiry ID and archive ID
SAMPLE_INQUIRY_ID  = "inq-001"
SAMPLE_ARCHIVE_ID  = "arch-001"

# ── Admin department credentials / IDs ───────────────────────────────────────
ADMIN_USER_EMAIL    = "test@example.com"   # ← Seeded Admin user
ADMIN_USER_PASSWORD = "123456"             # ← Seeded Admin password

# Asset IDs
SAMPLE_ASSET_EMPLOYEE_ID  = "EMP001"
SAMPLE_ASSET_ASSIGNMENT_ID = "assign-001"
SAMPLE_VENDOR_ASSET_RECORD_ID = "var-001"

# Offer letter ID (integer primary key)
SAMPLE_OFFER_LETTER_ID = 1

# Audit log IDs
SAMPLE_AUDIT_EMP_ID = "EMP001"

# Onboarding submission ID
SAMPLE_ONBOARDING_SUBMISSION_ID = "onboarding-sample-1"  # ← Seeded onboarding submission ID


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def random_string(n=8):
    return "".join(random.choices(string.ascii_lowercase, k=n))


# ─────────────────────────────────────────────────────────────────────────────
# TASK SETS — grouped by feature area
# ─────────────────────────────────────────────────────────────────────────────

class HealthTasks(TaskSet):
    """
    Lightweight health / smoke endpoints — no auth required.
    These are called most frequently to represent real-world baseline traffic.
    """

    @task(5)
    def health_check(self):
        self.client.get("/api/test", name="[Health] GET /api/test")

    @task(3)
    def rag_health(self):
        self.client.get("/api/rag/health", name="[RAG] GET /api/rag/health")

    @task(2)
    def rag_stats(self):
        self.client.get("/api/rag/stats", name="[RAG] GET /api/rag/stats")

    @task(2)
    def rag_sources(self):
        self.client.get("/api/rag/sources", name="[RAG] GET /api/rag/sources")

    @task(1)
    def stop(self):
        self.interrupt()


class AuthTasks(TaskSet):
    """
    Auth lifecycle — login → refresh → logout.
    """

    @task(3)
    def login(self):
        with self.client.post(
            "/api/login",
            json={"email": TEST_USER_EMAIL, "password": TEST_USER_PASSWORD},
            name="[Auth] POST /api/login",
            catch_response=True,
        ) as resp:
            if resp.status_code == 200:
                resp.success()
            else:
                resp.failure(f"Login failed: {resp.status_code} — {resp.text[:200]}")

    @task(1)
    def refresh_token(self):
        with self.client.post(
            "/api/refresh",
            name="[Auth] POST /api/refresh",
            catch_response=True,
        ) as resp:
            # 401 is expected if cookie isn't set; mark only server errors as failures
            if resp.status_code < 500:
                resp.success()
            else:
                resp.failure(f"Refresh 5xx: {resp.status_code}")

    @task(1)
    def stop(self):
        self.interrupt()


class EmployeeTasks(TaskSet):
    """
    Employee / HR endpoints — protected by authMiddleware.
    The parent user logs in on_start, so the session cookie is already set.
    """

    @task(4)
    def list_employees(self):
        self.client.get("/api/employees", name="[Employees] GET /api/employees")

    @task(2)
    def get_employee_by_empno(self):
        self.client.get(
            f"/api/employee/{SAMPLE_EMP_NO}",
            name="[Employees] GET /api/employee/:empNo",
        )

    @task(1)
    def stop(self):
        self.interrupt()


class ProcurementTasks(TaskSet):
    """
    Procurement / vendor onboarding endpoints.
    """

    @task(4)
    def get_onboarding_vendors(self):
        self.client.get(
            "/api/procurement/onboarding-vendors",
            name="[Procurement] GET /api/procurement/onboarding-vendors",
        )

    @task(3)
    def get_vendor_masters(self):
        self.client.get(
            "/api/procurement/vendors/master",
            name="[Procurement] GET /api/procurement/vendors/master",
        )

    @task(2)
    def get_blacklisted_vendors(self):
        self.client.get(
            "/api/procurement/vendors/blacklisted",
            name="[Procurement] GET /api/procurement/vendors/blacklisted",
        )

    @task(2)
    def get_vendor_registration(self):
        """Read a vendor registration by requestId (no auth needed)."""
        with self.client.get(
            f"/api/registration-data/{SAMPLE_REQUEST_ID}",
            name="[Procurement] GET /api/registration-data/:requestId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 400, 404):
                resp.success()

    @task(1)
    def stop(self):
        self.interrupt()


class ChatTasks(TaskSet):
    """
    Chat session + messaging endpoints.
    """

    @task(4)
    def get_user_chat_sessions(self):
        self.client.get(
            f"/api/chat/sessions/user/{SAMPLE_USER_ID}",
            name="[Chat] GET /api/chat/sessions/user/:user_id",
        )

    @task(3)
    def create_chat_session(self):
        payload = {
            "user_id": SAMPLE_USER_ID,
            "title": f"Load test session {random_string()}",
        }
        with self.client.post(
            "/api/chat/sessions",
            json=payload,
            name="[Chat] POST /api/chat/sessions",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
                # Store session_id for follow-up tasks if created successfully
                try:
                    data = resp.json()
                    session_id = data.get("id") or data.get("session_id")
                    if session_id:
                        self.user.session_id = session_id
                except Exception:
                    pass
            elif resp.status_code == 401:
                resp.success()  # Expected when not authed
            else:
                resp.failure(f"Create session failed: {resp.status_code}")

    @task(2)
    def add_message(self):
        """Post a message to a chat session."""
        session_id = getattr(self.user, "session_id", None)
        if not session_id:
            return
        payload = {
            "session_id": session_id,
            "content": f"Load test message {random_string()}",
            "role": "user",
        }
        self.client.post(
            "/api/chat/messages",
            json=payload,
            name="[Chat] POST /api/chat/messages",
        )

    @task(1)
    def stop(self):
        self.interrupt()


class ExportVendorTasks(TaskSet):
    """
    Export department — vendor registration & submission endpoints.
    Most are public (no auth needed), except approve/reject/revise which
    are called by the export head (EXIMUser handles those).
    """

    @task(5)
    def list_all_export_vendors(self):
        """Master export vendor list."""
        self.client.get(
            "/api/export/vendor",
            name="[Export] GET /api/export/vendor",
        )

    @task(4)
    def list_all_submissions(self):
        """Pending submissions queue."""
        self.client.get(
            "/api/export/vendor/submissions",
            name="[Export] GET /api/export/vendor/submissions",
        )

    @task(3)
    def list_rejected_submissions(self):
        self.client.get(
            "/api/export/vendor/submissions/rejected",
            name="[Export] GET /api/export/vendor/submissions/rejected",
        )

    @task(3)
    def get_single_submission(self):
        with self.client.get(
            f"/api/export/vendor/submissions/{SAMPLE_EXPORT_SUBMISSION_ID}",
            name="[Export] GET /api/export/vendor/submissions/:submissionId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(2)
    def get_submission_by_email(self):
        with self.client.get(
            f"/api/export/vendor/submissions/by-email/{SAMPLE_EXPORT_VENDOR_EMAIL}",
            name="[Export] GET /api/export/vendor/submissions/by-email/:email",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(2)
    def get_submission_revisions(self):
        with self.client.get(
            f"/api/export/vendor/submissions/{SAMPLE_EXPORT_SUBMISSION_ID}/revisions",
            name="[Export] GET /api/export/vendor/submissions/:submissionId/revisions",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(2)
    def get_vendor_by_id(self):
        with self.client.get(
            f"/api/export/vendor/{SAMPLE_EXPORT_VENDOR_ID}",
            name="[Export] GET /api/export/vendor/:vendorId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(1)
    def submit_vendor_registration(self):
        """Simulate an export vendor self-registering."""
        payload = {
            "companyName": f"Test Export Co {random_string()}",
            "email": f"{random_string()}@exportvendor.com",
            "contactPerson": "Load Test User",
            "phone": "9000000000",
            "gst": f"GST{random_string(10).upper()}",
        }
        with self.client.post(
            "/api/export/vendor/registration",
            json=payload,
            name="[Export] POST /api/export/vendor/registration",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
            elif resp.status_code == 400:
                resp.success()  # Validation errors are expected with dummy data
            else:
                resp.failure(f"Export registration failed: {resp.status_code}")

    @task(1)
    def stop(self):
        self.interrupt()


class EXIMInquiryTasks(TaskSet):
    """
    EXIM / Export inquiry system — protected by authMiddleware + isEXIM.
    Only used by EXIMUser (who logs in as dept-export).
    """

    @task(5)
    def list_inquiries(self):
        self.client.get(
            "/api/inquiry",
            name="[EXIM] GET /api/inquiry",
        )

    @task(4)
    def list_approved_archives(self):
        self.client.get(
            "/api/inquiry/archives/approved",
            name="[EXIM] GET /api/inquiry/archives/approved",
        )

    @task(3)
    def list_rejected_submissions(self):
        self.client.get(
            "/api/inquiry/submissions/rejected",
            name="[EXIM] GET /api/inquiry/submissions/rejected",
        )

    @task(3)
    def get_inquiry_submissions(self):
        self.client.get(
            f"/api/inquiry/submissions/{SAMPLE_INQUIRY_ID}",
            name="[EXIM] GET /api/inquiry/submissions/:inquiryId",
        )

    @task(2)
    def compare_approved_inquiry(self):
        with self.client.get(
            f"/api/inquiry/archives/approved/{SAMPLE_ARCHIVE_ID}/compare",
            name="[EXIM] GET /api/inquiry/archives/approved/:archiveId/compare",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(2)
    def create_inquiry(self):
        payload = {
            "title": f"Load Test Inquiry {random_string()}",
            "description": "Auto-generated load test inquiry",
            "deadline": "2026-12-31T00:00:00Z",
        }
        with self.client.post(
            "/api/inquiry",
            json=payload,
            name="[EXIM] POST /api/inquiry",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
                try:
                    data = resp.json()
                    inq_id = data.get("id") or data.get("inquiryId")
                    if inq_id:
                        self.user.created_inquiry_id = inq_id
                except Exception:
                    pass
            elif resp.status_code in (400, 401, 403):
                resp.success()  # Expected with dummy data or wrong dept
            else:
                resp.failure(f"Create inquiry failed: {resp.status_code}")

    @task(1)
    def get_vendor_inquiry_by_token(self):
        """Public token-based inquiry access (no auth)."""
        with self.client.get(
            "/api/inquiry/dummy-vendor-token-123",
            name="[EXIM-Public] GET /api/inquiry/:token",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(1)
    def get_my_vendor_submissions(self):
        """Public vendor submissions list (token-based)."""
        with self.client.get(
            f"/api/my-submissions?email={SAMPLE_EXPORT_VENDOR_EMAIL}",
            name="[EXIM-Public] GET /api/my-submissions",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 400, 404):
                resp.success()

    @task(1)
    def stop(self):
        self.interrupt()


class AdminTasks(TaskSet):
    """
    Admin department — covers:
      • Asset management (assignments + vendor assets)
      • Offer letters (generate, list, update status)
      • Audit logs dashboard + per-employee timeline
      • Mail: send candidate links & vendor registration links
      • HR onboarding: view submissions, approve candidates
      • Personalization: read/update user settings
      • Employee AI query (NLP-powered employee lookup)
    All routes require authMiddleware; AdminUser logs in on_start.
    """

    # ── Assets ────────────────────────────────────────────────────────────────
    @task(5)
    def list_asset_assignments(self):
        self.client.get(
            "/api/assets/assignments",
            name="[Admin/Assets] GET /api/assets/assignments",
        )

    @task(3)
    def get_employee_asset_assignment(self):
        with self.client.get(
            f"/api/assets/assignments/{SAMPLE_ASSET_EMPLOYEE_ID}",
            name="[Admin/Assets] GET /api/assets/assignments/:employeeId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(3)
    def list_vendor_assets(self):
        self.client.get(
            "/api/assets/vendor-assets",
            name="[Admin/Assets] GET /api/assets/vendor-assets",
        )

    @task(2)
    def get_vendor_asset_by_id(self):
        with self.client.get(
            f"/api/assets/vendor-assets/{SAMPLE_VENDOR_ASSET_RECORD_ID}",
            name="[Admin/Assets] GET /api/assets/vendor-assets/:recordId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    # ── Offer Letters ─────────────────────────────────────────────────────────
    @task(4)
    def list_offer_letters(self):
        self.client.get(
            "/api/offer-letters",
            name="[Admin/OfferLetters] GET /api/offer-letters",
        )

    @task(1)
    def create_offer_letter(self):
        payload = {
            "candidate_name": f"Test Candidate {random_string()}",
            "candidate_email": f"{random_string()}@candidate.com",
            "department": "Engineering",
            "designation": "Software Engineer",
            "annual_ctc": "600000",
            "joining_date": "2026-08-01",
            "offer_letter_number": f"OL-LOAD-{random_string(6).upper()}",
        }
        with self.client.post(
            "/api/offer-letters",
            json=payload,
            name="[Admin/OfferLetters] POST /api/offer-letters",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
            elif resp.status_code in (400, 401):
                resp.success()  # Validation / auth errors are non-critical here
            else:
                resp.failure(f"Create offer letter failed: {resp.status_code}")

    # ── Audit Logs ────────────────────────────────────────────────────────────
    @task(5)
    def get_all_audit_logs(self):
        """Admin dashboard — full audit log feed."""
        self.client.get(
            "/api/audit-logs",
            name="[Admin/Audit] GET /api/audit-logs",
        )

    @task(3)
    def get_employee_audit_timeline(self):
        self.client.get(
            f"/api/audit-logs/employee/{SAMPLE_AUDIT_EMP_ID}",
            name="[Admin/Audit] GET /api/audit-logs/employee/:empId",
        )

    # ── Mail (Admin) ──────────────────────────────────────────────────────────
    @task(2)
    def mail_send_candidate_links(self):
        """Admin sends onboarding links to candidates."""
        payload = {
            "candidates": [
                {
                    "name": f"Candidate {random_string()}",
                    "email": f"{random_string()}@test.com",
                }
            ]
        }
        with self.client.post(
            "/api/mail/admin/send-candidate-links",
            json=payload,
            name="[Admin/Mail] POST /api/mail/admin/send-candidate-links",
            catch_response=True,
        ) as resp:
            # Mail service may be unavailable in test env — treat 4xx as non-failure
            if resp.status_code < 500:
                resp.success()
            else:
                resp.failure(f"Send candidate links failed: {resp.status_code}")

    @task(2)
    def mail_send_vendor_registration_link(self):
        """Procurement admin sends vendor registration link."""
        payload = {
            "vendorEmail": f"{random_string()}@vendor.com",
            "vendorName": f"Vendor {random_string()}",
        }
        with self.client.post(
            "/api/mail/procurement/vendor-registration-link",
            json=payload,
            name="[Admin/Mail] POST /api/mail/procurement/vendor-registration-link",
            catch_response=True,
        ) as resp:
            if resp.status_code < 500:
                resp.success()
            else:
                resp.failure(f"Send vendor reg link failed: {resp.status_code}")

    # ── HR Onboarding (Admin view) ────────────────────────────────────────────
    @task(4)
    def list_onboarding_submissions(self):
        self.client.get(
            "/api/onboarding/submissions",
            name="[Admin/HR] GET /api/onboarding/submissions",
        )

    @task(3)
    def get_onboarding_submission_by_id(self):
        self.client.get(
            f"/api/onboarding/submission/{SAMPLE_ONBOARDING_SUBMISSION_ID}",
            name="[Admin/HR] GET /api/onboarding/submission/:id",
        )

    # ── Personalization ───────────────────────────────────────────────────────
    @task(3)
    def get_personalization(self):
        self.client.get(
            f"/api/personalization/{SAMPLE_USER_ID}",
            name="[Admin/Personalization] GET /api/personalization/:userId",
        )

    @task(1)
    def update_personalization(self):
        payload = {"theme": random.choice(["dark", "light"]), "language": "en"}
        with self.client.patch(
            f"/api/personalization/{SAMPLE_USER_ID}",
            json=payload,
            name="[Admin/Personalization] PATCH /api/personalization/:userId",
            catch_response=True,
        ) as resp:
            if resp.status_code < 500:
                resp.success()
            else:
                resp.failure(f"Update personalization failed: {resp.status_code}")

    # ── Employee AI Query ─────────────────────────────────────────────────────
    @task(2)
    def employee_ai_query(self):
        """Natural language employee lookup via AI."""
        sample_queries = [
            "Show me all employees in HR department",
            "Who joined after January 2025?",
            "List employees with designation Engineer",
            "Find employees in Finance department",
        ]
        payload = {"query": random.choice(sample_queries)}
        with self.client.post(
            "/api/employee-query",
            json=payload,
            name="[Admin/EmployeeQuery] POST /api/employee-query",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
            elif resp.status_code in (401, 400):
                resp.success()
            else:
                resp.failure(f"Employee query failed: {resp.status_code}")

    @task(1)
    def stop(self):
        self.interrupt()


class RagQueryTasks(TaskSet):
    """
    RAG / AI query endpoint — the heaviest endpoint in the system.
    Use lower weight; don't hammer it.
    """

    SAMPLE_QUERIES = [
        "What is the vendor approval process?",
        "How do I submit an onboarding form?",
        "Show me procurement policy details.",
        "What are the GST verification steps?",
        "List blacklisted vendors.",
    ]

    @task(3)
    def rag_query(self):
        payload = {
            "query": random.choice(self.SAMPLE_QUERIES),
            "department": "procurement",
        }
        with self.client.post(
            "/api/rag/query",
            json=payload,
            name="[RAG] POST /api/rag/query",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 201):
                resp.success()
            elif resp.status_code == 401:
                resp.success()  # Expected when not authed
            elif resp.status_code == 503:
                resp.failure("RAG service unavailable (503)")
            else:
                resp.failure(f"RAG query failed: {resp.status_code} — {resp.text[:200]}")

    @task(1)
    def stop(self):
        self.interrupt()


# ─────────────────────────────────────────────────────────────────────────────
# USER PROFILES
# ─────────────────────────────────────────────────────────────────────────────

class Global-ERPUser(HttpUser):
    host = "http://localhost:5001"
    wait_time = between(0.5, 1.5)

    tasks = {
        HealthTasks:       3,
        EmployeeTasks:     2,
        ProcurementTasks:  3,
        ChatTasks:         2,
        RagQueryTasks:     1,
        ExportVendorTasks: 2,
        AdminTasks:        2,
    }

    session_id = None
    token = None

    def on_start(self):
        for attempt in range(3):
            try:
                resp = self.client.post(
                    "/api/login",
                    json={"email": TEST_USER_EMAIL, "password": TEST_USER_PASSWORD},
                    name="[Auth] on_start login",
                )
                if resp.status_code == 200:
                    try:
                        data = resp.json()
                        self.token = data.get("token") or data.get("accessToken")
                        if self.token:
                            self.client.headers.update({"Authorization": f"Bearer {self.token}"})
                    except Exception:
                        pass
                    break
            except Exception:
                pass

    def on_stop(self):
        self.client.post("/api/logout", name="[Auth] on_stop logout")


class EXIMUser(HttpUser):
    host = "http://localhost:5001"
    wait_time = between(0.5, 1.5)
    weight = 2

    tasks = {
        EXIMInquiryTasks:  4,
        ExportVendorTasks: 3,
        HealthTasks:       1,
    }

    created_inquiry_id = None
    token = None

    def on_start(self):
        for attempt in range(3):
            try:
                resp = self.client.post(
                    "/api/login",
                    json={"email": EXIM_USER_EMAIL, "password": EXIM_USER_PASSWORD},
                    name="[Auth] EXIM on_start login",
                )
                if resp.status_code == 200:
                    try:
                        data = resp.json()
                        self.token = data.get("token") or data.get("accessToken")
                        if self.token:
                            self.client.headers.update({"Authorization": f"Bearer {self.token}"})
                    except Exception:
                        pass
                    break
            except Exception:
                pass

    def on_stop(self):
        self.client.post("/api/logout", name="[Auth] EXIM on_stop logout")


class AdminUser(HttpUser):
    host = "http://localhost:5001"
    wait_time = between(0.5, 1.5)
    weight = 1

    tasks = {
        AdminTasks:   6,
        HealthTasks:  1,
        RagQueryTasks: 1,
    }

    token = None

    def on_start(self):
        for attempt in range(3):
            try:
                resp = self.client.post(
                    "/api/login",
                    json={"email": ADMIN_USER_EMAIL, "password": ADMIN_USER_PASSWORD},
                    name="[Auth] Admin on_start login",
                )
                if resp.status_code == 200:
                    try:
                        data = resp.json()
                        self.token = data.get("token") or data.get("accessToken")
                        if self.token:
                            self.client.headers.update({"Authorization": f"Bearer {self.token}"})
                    except Exception:
                        pass
                    break
            except Exception:
                pass

    def on_stop(self):
        self.client.post("/api/logout", name="[Auth] Admin on_stop logout")


class PublicUser(HttpUser):
    host = "http://localhost:5001"
    wait_time = between(0.5, 1.5)
    weight = 2

    tasks = {
        HealthTasks: 5,
    }

    @task(3)
    def read_vendor_registration(self):
        with self.client.get(
            f"/api/registration-data/{SAMPLE_REQUEST_ID}",
            name="[Public] GET /api/registration-data/:requestId",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 400, 404):
                resp.success()

    @task(2)
    def browse_export_vendors(self):
        """Public can browse the export vendor master list."""
        self.client.get(
            "/api/export/vendor",
            name="[Public/Export] GET /api/export/vendor",
        )

    @task(1)
    def check_export_submission_by_email(self):
        """Vendor checking their own submission status."""
        with self.client.get(
            f"/api/export/vendor/submissions/by-email/{SAMPLE_EXPORT_VENDOR_EMAIL}",
            name="[Public/Export] GET /api/export/vendor/submissions/by-email/:email",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(1)
    def health(self):
        self.client.get("/api/test", name="[Public] GET /api/test")


# ─────────────────────────────────────────────────────────────────────────────
# EVENT HOOKS — print a summary banner on test start
# ─────────────────────────────────────────────────────────────────────────────

@events.test_start.add_listener
def on_test_start(environment, **kwargs):
    print("\n" + "=" * 60)
    print("  PROJECT GLOBALERP -- Load Test Starting")
    print(f"  Target        : {environment.host or 'http://localhost:3001'}")
    print(f"  Internal user : {TEST_USER_EMAIL}")
    print(f"  EXIM user     : {EXIM_USER_EMAIL}")
    print(f"  Admin user    : {ADMIN_USER_EMAIL}")
    print(f"  User profiles : Global-ERPUser | EXIMUser | AdminUser | PublicUser")
    print("=" * 60 + "\n")


@events.test_stop.add_listener
def on_test_stop(environment, **kwargs):
    print("\n" + "=" * 60)
    print("  PROJECT GLOBALERP -- Load Test Complete")
    stats = environment.runner.stats.total
    print(f"  Total requests : {stats.num_requests}")
    print(f"  Failures       : {stats.num_failures}")
    print(f"  Avg resp time  : {stats.avg_response_time:.1f} ms")
    print(f"  RPS            : {stats.current_rps:.1f}")
    print("=" * 60 + "\n")
