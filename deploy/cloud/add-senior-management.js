// Adds (or finds) three senior-management people, gives each a login with the Senior Management role and their mobile
// number, and a starting PIN of their own. Run by add-senior-management.ps1 inside the backend image. Never deletes.
const prisma = require("/app/dist/prisma/client").default;
const pins = require("/app/dist/services/pin.service");
const crypto = require("crypto");
const bcrypt = require("/app/node_modules/bcrypt");

const PEOPLE = JSON.parse(process.env.SENIOR_PEOPLE || "[]"); // [{ "name": "...", "mobile": "10 digits" }], set by the .ps1 from handover\senior-people.json (not in GitHub)

async function nextEmpno() {
  const rows = await prisma.employee.findMany({ where: { EMPNO: { startsWith: "EMP" } }, select: { EMPNO: true } });
  let max = 0;
  for (const r of rows) { const n = Number(r.EMPNO.slice(3)); if (Number.isFinite(n) && n > max) max = n; }
  return "EMP" + String(max + 1).padStart(3, "0");
}

(async () => {
  if (!PEOPLE.length) throw new Error("No people given: create handover/senior-people.json.");
  console.log("name,employee no,mobile,login,starting PIN,note");
  for (const p of PEOPLE) {
    const notes = [];
    let emp = await prisma.employee.findFirst({ where: { name: { equals: p.name, mode: "insensitive" }, deletedAt: null } });
    if (!emp) {
      emp = await prisma.employee.create({ data: { EMPNO: await nextEmpno(), name: p.name, department: "Management", dateOfJoining: new Date(), grade: "Senior Management", presentMobile: p.mobile, createdBy: "setup script" } });
      notes.push("new employee, department Management and joining date today: correct them in Employee Master");
    } else {
      if (emp.grade !== "Senior Management") { await prisma.employee.update({ where: { EMPNO: emp.EMPNO }, data: { grade: "Senior Management" } }); notes.push("level set to Senior Management"); }
      notes.push("existing employee");
    }
    const taken = await prisma.$queryRaw`select user_id from login_mobiles where mobile = ${p.mobile}`;
    let user = await prisma.user.findFirst({ where: { employee_id: emp.EMPNO } });
    if (taken[0] && (!user || taken[0].user_id !== user.id)) { console.log(`${p.name},${emp.EMPNO},${p.mobile},,,SKIPPED: this mobile already belongs to another login`); continue; }
    if (!user) {
      const email = (p.name.split(" ")[0] + "." + p.name.split(" ").pop()[0]).toLowerCase() + "@example.com";
      user = await prisma.user.create({ data: { employee_id: emp.EMPNO, username: p.name, email, password_hash: await bcrypt.hash(crypto.randomBytes(24).toString("base64url"), 10), role: "MANAGEMENT" } });
      notes.push("login created");
    } else if (user.role !== "MANAGEMENT" && ["JUNIOR", "EMPLOYEE", "TEAM_LEADER", "SENIOR_MANAGER"].includes(user.role)) {
      user = await prisma.user.update({ where: { id: user.id }, data: { role: "MANAGEMENT" } }); notes.push("login role set to Senior Management");
    } else notes.push("login kept as " + user.role);
    await prisma.$executeRaw`insert into login_mobiles (user_id, mobile) values (${user.id}, ${p.mobile}) on conflict (user_id) do update set mobile = ${p.mobile}, updated_at = now()`;
    const pin = await pins.giveStartingPin(user.id);
    console.log(`${p.name},${emp.EMPNO},${p.mobile},${user.email},${pin},${notes.join("; ")}`);
  }
  process.exit(0);
})().catch((e) => { console.error(String(e.message).split("\n").slice(-2).join(" ")); process.exit(1); });
