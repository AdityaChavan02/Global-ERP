/**
 * Safe attack tests against a THROWAWAY copy of the server with an empty database and made-up people.
 * Never run against real data: it refuses unless the database name ends in "_sectest".
 *
 *   node attack.js              (inside the test container, with the server already listening on :5000)
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const bcrypt = require("/app/node_modules/bcrypt");
const jwt = require("/app/node_modules/jsonwebtoken");
const { PrismaClient } = require("/app/node_modules/@prisma/client");

if (!/_sectest(\?|$)/.test(process.env.DATABASE_URL || "")) {
    console.error("Refusing to run: DATABASE_URL is not a _sectest database.");
    process.exit(2);
}

const db = new PrismaClient();
const BASE = "http://localhost:5000";
const ORG = "default-org";
const PASS = "T!" + crypto.randomBytes(9).toString("base64url");
const results = [];
const check = (id, name, ok, detail = "") => results.push({ id, name, ok: !!ok, detail: ok ? "" : String(detail).slice(0, 160) });

async function call(method, url, { body, cookies, token, form, headers = {} } = {}) {
    const h = { ...headers };
    if (cookies) h.cookie = cookies;
    if (token) h.authorization = `Bearer ${token}`;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { h["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const r = await fetch(BASE + url, { method, headers: h, body: payload, redirect: "manual" });
    const buf = Buffer.from(await r.arrayBuffer());
    let json = null;
    try { json = JSON.parse(buf.toString("utf8")); } catch { /* not json */ }
    const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    return { status: r.status, json, text: buf.toString("utf8"), buf, headers: r.headers, cookie: set.map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; "), set };
}

let ipCounter = 10;
const fresh = () => ({ "x-forwarded-for": `10.9.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}` });
const login = (email, password = PASS, extra = {}) => call("POST", "/api/login", { body: { email, password, ...extra }, headers: fresh() });

async function seed() {
    await db.organization.upsert({ where: { id: ORG }, update: {}, create: { id: ORG, name: "Test Org", slug: "test-org" } });
    for (const [id, name] of [["dept-hr", "HR"], ["dept-ops", "Operations"]]) {
        await db.department.create({ data: { id, name, organizationId: ORG } });
    }
    const people = [
        ["EMP901", "Asha Test", "dept-ops", "JUNIOR", "ACTIVE", "EMP903"],
        ["EMP902", "Bimal Test", "dept-ops", "JUNIOR", "ACTIVE", "EMP903"],
        ["EMP903", "Chitra Head", "dept-ops", "TEAM_LEADER", "ACTIVE", null],
        ["EMP904", "Devan Hr", "dept-hr", "HR", "ACTIVE", null],
        ["EMP905", "Exited Person", "dept-ops", "JUNIOR", "EXITED", null],
    ].reverse();
    const hash = await bcrypt.hash(PASS, 10);
    const users = {};
    for (const [empno, name, dept, role, status, manager] of people) {
        await db.employee.create({ data: { EMPNO: empno, name, status, department: dept === "dept-hr" ? "HR" : "Operations", ...(manager ? { reportingManagerId: manager } : {}) } });
        users[empno] = await db.user.create({
            data: { employee_id: empno, username: name, email: `${empno.toLowerCase()}@test.invalid`, password_hash: hash, role, department_id: dept, organizationId: ORG },
        });
    }
    return users;
}

async function main() {
    const users = await seed();
    // The test HR person is the security contact and the one who manages access.
    for (const key of ["security.contact_empno", "access.configurer_empno"]) {
        await db.$executeRaw`insert into hr_policy_config (key, value, effective_from, created_at, updated_at, organization_id) values (${key}, '"EMP904"'::jsonb, now(), now(), now(), 'default-org')`;
    }
    const mail = (e) => users[e].email;

    // ── Not signed in ────────────────────────────────────────────────────────
    const gets = ["/api/employees", "/api/audit-logs", "/api/forms/onboarding", "/api/storage/files", "/api/storage-only/files", "/api/reimbursements/all",
        "/api/channels", "/api/notifications", `/api/personalization/${users.EMP902.id}`, "/api/attendance/register", "/api/employee/EMP902/attendance",
        "/storage/documents-received-via-form/hrms/employee-documents/EMP902/x.pdf", "/api/employees/export.csv", "/api/payslips", "/api/grievances/my-grievances"];
    for (const url of gets) {
        const r = await call("GET", url);
        check("U1", `no sign-in: GET ${url}`, [401, 403, 404].includes(r.status) && !/EMP90\d.*name/i.test(r.text), r.status + " " + r.text);
    }
    for (const [url, body] of [["/api/mail/send", { to: "a@test.invalid", subject: "x", html: "x" }], ["/api/channels", { name: "x" }], ["/api/onboarding/submit", { name: "x", email: "x@test.invalid", formData: {} }]]) {
        const r = await call("POST", url, { body });
        check("U2", `no sign-in: POST ${url}`, [401, 403, 404].includes(r.status), r.status);
    }
    for (const url of ["/api/tasks", "/api/calendar/events", "/api/pmg/projects", "/api/finance/master-employees"]) {
        const r = await call("GET", url);
        check("U3", `switched-off area: ${url}`, [401, 404].includes(r.status), r.status);
    }

    // ── Forged tokens ────────────────────────────────────────────────────────
    const claims = { id: users.EMP904.id, role: "HR", employee_id: "EMP904" };
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.`;
    check("T1", "unsigned token refused", (await call("GET", "/api/audit-logs", { token: none })).status === 401);
    check("T2", "token signed with the old built-in secret refused", (await call("GET", "/api/audit-logs", { token: jwt.sign(claims, "your_very_secret_key_123") })).status === 401);

    // ── Sign-in ──────────────────────────────────────────────────────────────
    const wrong = await login(mail("EMP901"), "nope-nope-nope");
    const unknown = await login("nobody@test.invalid", "nope-nope-nope");
    check("A1", "wrong password and unknown email look the same", wrong.status === 401 && unknown.status === 401 && wrong.json?.message === unknown.json?.message, `${wrong.status}/${unknown.status}`);
    const exited = await login(mail("EMP905"));
    check("A2", "an exited employee cannot sign in", exited.status === 403 && !exited.cookie, exited.status);
    const A = await login(mail("EMP901"));
    const B = await login(mail("EMP902"));
    const H = await login(mail("EMP903"));
    const HR = await login(mail("EMP904"));
    check("A3", "correct sign-in works", [A, B, H, HR].every((r) => r.status === 200 && r.cookie), [A.status, B.status, H.status, HR.status].join());
    check("A4", "sign-in cookies are HttpOnly and SameSite", A.set.every((c) => /HttpOnly/i.test(c) && /SameSite/i.test(c)), A.set.join(" | "));
    const stored = await db.refreshToken.findFirst({ where: { user_id: users.EMP901.id } });
    check("A5", "long-lived token is stored only as a fingerprint", stored && stored.token.length === 64 && !A.cookie.includes(stored.token), stored?.token.length);

    // ── One employee against another ─────────────────────────────────────────
    const as = (who) => ({ cookies: who.cookie });
    check("Z1", "cannot read a colleague's personal settings", (await call("GET", `/api/personalization/${users.EMP902.id}`, as(A))).status === 403);
    check("Z2", "cannot change a colleague's personal settings", (await call("PATCH", `/api/personalization/${users.EMP902.id}`, { ...as(A), body: { nickname: "x" } })).status === 403);
    for (const url of ["/api/storage/files", "/api/storage-only/files"]) check("Z3", `ordinary employee cannot list stored files (${url})`, (await call("GET", url, as(A))).status === 403);
    check("Z4", "ordinary employee cannot delete stored files", (await call("DELETE", "/api/storage-only/files/pdfs%2Fx.pdf", as(A))).status === 403);
    check("Z5", "ordinary employee cannot send company email", (await call("POST", "/api/mail/send", { ...as(A), body: { to: "x@test.invalid", subject: "x", html: "x" } })).status === 403);
    check("Z6", "cannot read a colleague's attendance", (await call("GET", "/api/employee/EMP902/attendance", as(A))).status === 403);
    check("Z7", "cannot read all claims", (await call("GET", "/api/reimbursements/all", as(A))).status === 403);
    const logs = await call("GET", "/api/audit-logs?limit=200", as(A));
    check("Z8", "audit trail shows only own entries", logs.status === 200 && logs.json.logs.every((l) => l.userId === users.EMP901.id || l.targetEmpno === "EMP901"), logs.status);
    for (const url of ["/api/employees/export.csv"]) check("Z9", "cannot export the employee list", [401, 403].includes((await call("GET", url, as(A))).status));

    // ── Private channels ─────────────────────────────────────────────────────
    const ch = await call("POST", "/api/channels", { ...as(H), body: { name: "heads-only", memberEmpnos: ["EMP902"] } });
    const cid = ch.json?.channel?.id;
    check("C0", "a head can create a channel", !!cid, ch.status + " " + ch.text);
    if (cid) {
        const msg = await call("POST", `/api/channels/${cid}/messages`, { ...as(B), body: { body: "hello" } });
        const mid = msg.json?.message?.id;
        check("C1", "outsider cannot add themself", (await call("POST", `/api/channels/${cid}/members`, { ...as(A), body: { employeeIds: ["EMP901"] } })).status === 403);
        check("C2", "outsider cannot read messages", (await call("GET", `/api/channels/${cid}/messages`, as(A))).status === 403);
        check("C3", "outsider cannot rename the channel", (await call("PATCH", `/api/channels/${cid}`, { ...as(A), body: { name: "owned" } })).status === 403);
        check("C4", "outsider cannot edit a message", (await call("PATCH", `/api/channels/messages/${mid}`, { ...as(A), body: { body: "changed" } })).status === 403);
        check("C5", "outsider cannot delete a message", (await call("DELETE", `/api/channels/messages/${mid}`, as(A))).status === 403);
        check("C6", "outsider cannot remove a member", (await call("DELETE", `/api/channels/${cid}/members/EMP902`, as(A))).status === 403);
        check("C7", "writer can still edit their own message", (await call("PATCH", `/api/channels/messages/${mid}`, { ...as(B), body: { body: "hello again" } })).status === 200);
        const js = await call("POST", `/api/channels/${cid}/messages`, { ...as(B), body: { body: "x", attachments: [{ fileName: "x", url: "javascript:alert(1)" }] } });
        check("X1", "a link that runs code is refused", js.status === 400, js.status);
    }

    const issue = { subject: "Test issue", description: "Made-up text" };
    const once = await call("POST", "/api/grievances", { ...as(B), body: issue });
    const twice = await call("POST", "/api/grievances", { ...as(B), body: issue });
    check("O1", "the same issue cannot be raised twice by a double tap", once.status === 201 && twice.status === 409, `${once.status}/${twice.status}`);
    check("N1", "the server does not run as administrator", process.getuid() !== 0, process.getuid());
    const gid = once.json?.data?.id;
    check("M1", "nobody else can delete your sent request", (await call("DELETE", `/api/my-requests/issue/${gid}`, as(A))).status === 409);
    check("M2", "nobody else can change it", (await call("PATCH", `/api/my-requests/issue/${gid}`, { ...as(A), body: { subject: "changed" } })).status === 409);
    const edited = await call("PATCH", `/api/my-requests/issue/${gid}`, { ...as(B), body: { subject: "Corrected subject" } });
    check("M3", "you can correct it before anyone acts", edited.status === 200, edited.status + " " + edited.text);
    const gone = await call("DELETE", `/api/my-requests/issue/${gid}`, as(B));
    check("M4", "you can withdraw it, and that is recorded", gone.status === 200 && (await db.auditLog.count({ where: { entityId: gid, moduleName: "Requests" } })) === 2, gone.status + " " + gone.text);
    const acted = await call("POST", "/api/grievances", { ...as(B), body: { subject: "Second issue", description: "Made-up" } });
    await db.grievance.update({ where: { id: acted.json.data.id }, data: { status: "ASSIGNED" } });
    check("M5", "once someone has acted it cannot be changed", (await call("DELETE", `/api/my-requests/issue/${acted.json.data.id}`, as(B))).status === 409);

    const acc = await call("GET", "/api/access/me", as(B));
    const pm = await call("GET", "/api/phone-punch/me", as(B));
    check("Q1", "phone punch is off for people nobody switched on", acc.json?.phonePunch === false && pm.json?.enabled === false, `${acc.status} ${acc.json?.phonePunch} ${pm.json?.enabled}`);
    check("Q2", "and they cannot accept its notice or enrol", (await call("POST", "/api/phone-punch/consent", { ...as(B), body: { accept: true } })).status === 403);
    check("Q3", "and cannot switch themselves on", (await call("PUT", "/api/phone-punch/admin/profile/EMP902", { ...as(B), body: { enabled: true, siteIds: [] } })).status === 403);

    check("Q4", "an employee cannot see where others punched", (await call("GET", "/api/phone-punch/proof", as(B))).status === 403);
    check("Q5", "or their punch pictures", (await call("GET", "/api/phone-punch/proof/any-id/picture", as(B))).status === 403);
    check("P1", "a stranger cannot change a PIN", (await call("POST", "/api/pin/change", { body: { currentPin: "482913", pin: "519204" }, headers: fresh() })).status === 401);
    check("P2", "a forged ticket cannot choose a PIN", (await call("POST", "/api/pin/new", { body: { ticket: `1|${Date.now() + 60000}|` + "0".repeat(64), pin: "482913" }, headers: fresh() })).status === 400);
    const noPin = await call("POST", "/api/pin/sign-in", { body: { mobile: "9000000001", pin: "112026" }, headers: fresh() });
    check("P3", "an unknown number gets nothing, even with the starting PIN", noPin.status === 401 && noPin.json?.code === "PIN_REFUSED", noPin.status + " " + noPin.text);
    check("P4", "an employee cannot see or change sign-in numbers", (await call("GET", "/api/pin/numbers", as(B))).status === 403 && (await call("PUT", "/api/pin/numbers/1", { ...as(B), body: { mobile: "9000000002" } })).status === 403);
    check("P5", "or reset someone's PIN", (await call("POST", "/api/pin/reset/1", as(B))).status === 403);

    check("P6", "the passkey cannot be skipped without having just signed in", (await call("POST", "/api/passkey/skip", { body: { setupToken: `1|${Date.now() + 60000}||` + "0".repeat(64) }, headers: fresh() })).status === 401);

    // ── Files ────────────────────────────────────────────────────────────────
    const upload = (url, who, name, type, bytes, folder) => {
        const f = new FormData();
        f.append("folder", folder);
        f.append("file", new Blob([bytes], { type }), name);
        return call("POST", url, { cookies: who?.cookie, form: f, headers: fresh() });
    };
    const pdf = Buffer.from("%PDF-1.4\n% made-up test file\n" + "A".repeat(4000));
    check("F1", "stranger cannot upload to any folder", (await upload("/api/storage-only/upload", null, "a.pdf", "application/pdf", pdf, "channel-files")).status === 401);
    check("F2", "a script renamed to .pdf is refused", (await upload("/api/storage-only/upload", A, "a.pdf", "application/pdf", Buffer.from("<script>x</script>"), "channel-files")).status === 400);
    check("F10", "a PDF carrying a script is refused", (await upload("/api/storage-only/upload", A, "a.pdf", "application/pdf", Buffer.from("%PDF-1.4\n1 0 obj << /S /JavaScript /JS (app.alert(1)) >> endobj"), "channel-files")).status === 400);
    check("F3", "folder escaping is refused", (await upload("/api/storage-only/upload", A, "a.pdf", "application/pdf", pdf, "../../x")).status === 400);
    const esc = await upload("/api/assets/storage/upload", A, "a.pdf", "application/pdf", pdf, "../../../../tmp/escape");
    check("F4", "asset upload cannot leave its folder", esc.status >= 400 && !fs.existsSync("/tmp/escape"), esc.status);
    const idDoc = await upload("/api/storage-only/upload", HR, "id.pdf", "application/pdf", pdf, "candidate-documents/General/cand_" + "a".repeat(32));
    const link = idDoc.json?.downloadURL;
    check("F5", "HR can upload an identity document", !!link, idDoc.status + " " + idDoc.text);
    if (link) {
        check("F6", "its address cannot be guessed", /_[0-9a-f]{32}_/.test(link), link);
        check("F7", "ordinary employee cannot open it", (await call("GET", link, as(A))).status === 404);
        check("F8", "stranger cannot open it", (await call("GET", link)).status === 401);
        const got = await call("GET", link, as(HR));
        check("F9", "HR opens it intact", got.status === 200 && got.buf.equals(pdf), got.status);
        const onDisk = fs.readFileSync(path.join("/app/uploads/storage", link.replace("/storage/", "")));
        check("E1", "stored file is encrypted on disk", onDisk.subarray(0, 4).toString() === "CHR1" && !onDisk.includes("made-up test file"), onDisk.subarray(0, 8).toString("hex"));
        check("E2", "stored file is smaller than the original", onDisk.length < pdf.length, `${onDisk.length}/${pdf.length}`);
    }

    // ── Identity numbers in the database ─────────────────────────────────────
    const appDb = require("/app/dist/prisma/client").default;
    await appDb.employee.update({ where: { EMPNO: "EMP902" }, data: { aadhaar: "999911112222", bankAccountNumber: "000123456789" } });
    const raw = await db.$queryRaw`select aadhaar, "bankAccountNumber" from "Employee" where "EMPNO" = 'EMP902'`;
    const back = await appDb.employee.findUnique({ where: { EMPNO: "EMP902" } });
    check("E3", "identity numbers are encrypted in the database", raw[0].aadhaar.startsWith("enc:v1:") && raw[0].bankAccountNumber.startsWith("enc:v1:"), raw[0].aadhaar.slice(0, 6));
    check("E4", "the app still reads them correctly", back.aadhaar === "999911112222" && back.bankAccountNumber === "000123456789");

    // ── Audit evidence ───────────────────────────────────────────────────────
    let changed = true;
    try { await db.$executeRaw`update audit_logs set action = action where id = (select id from audit_logs limit 1)`; } catch { changed = false; }
    check("L1", "audit entries cannot be edited", !changed);
    check("L2", "failed sign-ins are recorded", (await db.auditLog.count({ where: { action: { startsWith: "Sign-in refused" } } })) >= 2);
    const rls = await db.$queryRaw`select count(*)::int as n from pg_tables where schemaname='public' and not rowsecurity`;
    check("L3", "row-level security is on for every table", rls[0].n === 0, rls[0].n);

    // ── Password reset guessing ──────────────────────────────────────────────
    const codeHash = await bcrypt.hash("424242", 10);
    await db.accountAccessEvent.create({ data: { userId: users.EMP902.id, type: "FORGOT_PASSWORD_REQUESTED", sentToEmail: mail("EMP902"), codeHash, codeExpiresAt: new Date(Date.now() + 600000), organizationId: ORG } });
    for (let i = 0; i < 5; i++) await call("POST", "/api/verify-reset-code", { body: { email: mail("EMP902"), code: "00000" + i }, headers: fresh() });
    const sixth = await call("POST", "/api/verify-reset-code", { body: { email: mail("EMP902"), code: "424242" }, headers: fresh() });
    check("P1", "after five wrong guesses the code is dead", sixth.status === 400, sixth.status);

    // ── Sessions ─────────────────────────────────────────────────────────────
    const A2 = await login(mail("EMP901"));
    const weak = await call("POST", "/api/set-new-password", { cookies: A2.cookie, body: { currentPassword: PASS, newPassword: "short" } });
    check("P2", "a short password is refused", weak.status === 400, weak.status);
    const noOld = await call("POST", "/api/set-new-password", { cookies: A2.cookie, body: { newPassword: "Another-Long-Pass-91" } });
    check("P3", "changing password needs the current one", noOld.status === 400, noOld.status);
    await new Promise((r) => setTimeout(r, 1100));
    const changedPw = await call("POST", "/api/set-new-password", { cookies: A2.cookie, body: { currentPassword: PASS, newPassword: "Another-Long-Pass-91" } });
    check("S1", "password change succeeds", changedPw.status === 200, changedPw.status + " " + changedPw.text);
    await new Promise((r) => setTimeout(r, 5500));
    check("S2", "other devices are signed out by it (access token)", (await call("GET", "/api/notifications", as(A))).status === 401);
    check("S3", "other devices are signed out by it (refresh token)", (await call("POST", "/api/refresh", as(A))).status === 401);
    const first = await call("POST", "/api/refresh", as(B));
    check("S4", "refresh rotates the token", first.status === 200 && first.cookie !== B.cookie, first.status);
    await new Promise((r) => setTimeout(r, 21000));
    const replay = await call("POST", "/api/refresh", as(B));
    check("S5", "an old refresh token is refused", replay.status === 401, replay.status);
    check("S6", "and using it ends that person's sessions", (await call("POST", "/api/refresh", { cookies: first.cookie })).status === 401);
    await db.employee.update({ where: { EMPNO: "EMP903" }, data: { status: "EXITED" } });
    await new Promise((r) => setTimeout(r, 5500));
    check("S7", "marking someone exited ends their open session", (await call("GET", "/api/notifications", as(H))).status === 401);

    // ── Forgot password without a mailbox ────────────────────────────────────
    const asked = await call("POST", "/api/forgot-password", { body: { email: mail("EMP901") }, headers: fresh() });
    await new Promise((r) => setTimeout(r, 2000));
    check("W1", "forgot password without a mailbox tells the contact", asked.status === 200 && (await db.notification.count({ where: { recipientEmployeeId: "EMP904", title: { contains: "cannot sign in" } } })) === 1, asked.status);
    const hr2 = await login(mail("EMP904"));
    const other = await login(mail("EMP901"), "Another-Long-Pass-91");
    check("W2", "an ordinary person cannot make a reset code", (await call("POST", "/api/account-access/reset-code/EMP902", { cookies: other.cookie })).status === 403);
    const made = await call("POST", "/api/account-access/reset-code/EMP902", { cookies: hr2.cookie });
    check("W3", "the access manager can", made.status === 200 && /^\d{6}$/.test(made.json?.code || ""), made.status + " " + made.text);
    const reset = await call("POST", "/api/reset-password", { body: { email: mail("EMP902"), code: made.json?.code, newPassword: "Fresh-Start-Pass-77" }, headers: fresh() });
    check("W4", "the code sets a new password", reset.status === 200 && (await login(mail("EMP902"), "Fresh-Start-Pass-77")).status === 200, reset.status + " " + reset.text);
    check("W5", "sign-in cookies vanish when the browser closes", other.set.every((c) => !/Max-Age|Expires/i.test(c)), other.set.join(" | "));
    const life = await db.refreshToken.findFirst({ where: { user_id: users.EMP901.id }, orderBy: { id: "desc" } });
    check("W6", "an unused session ends within ten minutes", life && life.expires_at.getTime() - Date.now() <= 10 * 60_000, life?.expires_at);
    check("W7", "other devices can be signed out", (await call("POST", "/api/sessions/end-others", { cookies: other.cookie })).status === 200);
    check("W8", "prototype tricks are refused", (await call("POST", "/api/grievances", { cookies: hr2.cookie, headers: { "content-type": "application/json" }, body: JSON.parse('{"subject":"x","description":"y","__proto__":{"role":"ADMIN"}}') })).status === 400);

    // ── Errors, headers and limits ───────────────────────────────────────────
    const big = await call("POST", "/api/login", { body: { email: "x@test.invalid", password: "x".repeat(2 * 1024 * 1024) }, headers: fresh() });
    check("D1", "oversized sign-in request is refused", big.status === 413, big.status);
    const h = await call("GET", "/api/health");
    check("H1", "security headers present", h.headers.get("x-content-type-options") === "nosniff" && h.headers.get("x-frame-options") === "DENY" && h.headers.get("cache-control") === "no-store" && !h.headers.get("x-powered-by"));
    const cors = await call("GET", "/api/health", { headers: { origin: "https://evil.example" } });
    check("H2", "other websites are not allowed by CORS", !cors.headers.get("access-control-allow-origin"), cors.headers.get("access-control-allow-origin"));
    let last;
    const same = { "x-forwarded-for": "10.200.200.200" };
    for (let i = 0; i < 12; i++) last = await call("POST", "/api/login", { body: { email: mail("EMP904"), password: "wrong-wrong" }, headers: same });
    check("R1", "repeated wrong passwords are slowed down", last.status === 429, last.status);

    await cloudChecks(mail);

    const failed = results.filter((r) => !r.ok);
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.id}  ${r.name}${r.detail ? "   -> " + r.detail : ""}`);
    console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
    await db.$disconnect();
    await appDb.$disconnect();
    process.exit(failed.length ? 1 : 0);
}

/** The same server as it runs behind Firebase Hosting, started a second time on another port. */
async function cloudChecks(mail) {
    const { spawn } = require("child_process");
    const jobsKey = crypto.randomBytes(32).toString("hex");
    const server = spawn("node", ["dist/server.js"], { cwd: "/app", env: { ...process.env, PORT: "5001", SINGLE_COOKIE: "true", JOBS_KEY: jobsKey, DISABLE_DEVICE_POLLER: "true" }, stdio: "ignore" });
    const base = "http://localhost:5001";
    const req = async (method, url, { cookie, body, headers = {} } = {}) => {
        const r = await fetch(base + url, { method, headers: { ...headers, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const set = r.headers.getSetCookie();
        return { status: r.status, set, cookie: set.map((c) => c.split(";")[0]).join("; "), json: await r.json().catch(() => null) };
    };
    try {
        for (let i = 0; i < 40; i++) {
            if (await fetch(base + "/api/health").then((r) => r.ok).catch(() => false)) break;
            await new Promise((r) => setTimeout(r, 1000));
        }
        const inn = await req("POST", "/api/login", { body: { email: mail("EMP904"), password: PASS }, headers: { "x-forwarded-for": "10.77.0.1" } });
        const only = inn.set.length === 1 && inn.set[0].startsWith("__session=") && /HttpOnly/i.test(inn.set[0]) && /Secure/i.test(inn.set[0]);
        check("G1", "cloud sign-in uses one __session cookie, HttpOnly and Secure", inn.status === 200 && only, `${inn.status} ${inn.set.map((c) => c.split("=")[0])}`);
        check("G2", "that cookie signs requests in", (await req("GET", "/api/notifications", { cookie: inn.cookie })).status === 200);
        const again = await req("POST", "/api/refresh", { cookie: inn.cookie });
        check("G3", "it can be renewed", again.status === 200 && again.set.length === 1 && again.cookie !== inn.cookie, again.status);
        const out = await req("POST", "/api/logout", { cookie: again.cookie });
        check("G4", "signing out clears it", out.status === 200 && out.set.some((c) => /^__session=;/.test(c)), out.set.join(" | "));
        check("G5", "job addresses are hidden without the key", (await req("POST", "/internal/run/frequent")).status === 404);
        const job = await req("POST", "/internal/run/frequent", { headers: { "x-jobs-key": jobsKey } });
        check("G6", "and run with it", job.status === 200 && Object.values(job.json || {}).every((v) => v === "ok"), JSON.stringify(job.json));
        const agent = require("/app/dist/agent/punchAgent");
        const row = { deviceUserId: "7", punchAt: new Date(2026, 10, 29, 9, 5, 3), verifyMode: 15 };
        check("G7", "punch agent writes the line the server reads", agent.line(row) === "7\t2026-11-29 09:05:03\t0\t15", agent.line(row));
        check("G8", "a refused key does not count as sent", !agent.accepted(200, "OK") && agent.accepted(200, "OK: 0"));
    } finally {
        server.kill();
    }
}

main().catch((e) => {
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.id}  ${r.name}`);
    console.error("test run stopped:", e.message);
    process.exit(2);
});
