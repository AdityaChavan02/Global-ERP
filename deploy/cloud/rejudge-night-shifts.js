// Judges one person's saved days again under the current rules (day cuts and overtime), for days that were read
// against the wrong shift. Attendance times are not touched; the previous cut and overtime of every changed day is
// written to the audit log. The payslip is only PRINTED as it would now be, never saved here.
// Runs inside the server image against the database in DATABASE_URL, with TZ=Asia/Kolkata.
//   EMPNO=EMP008  MONTH=2026-10
const path = "/app/dist";
const prisma = require(path + "/prisma/client").default;
const { recomputePenalties } = require(path + "/services/attendancePenalty.service");
const { refreshOvertime } = require(path + "/services/biometricAttendance.service");
const { loadPayPeriod, refreshStoredPayslip } = require(path + "/services/payslipRefresh.service");

const empNo = process.env.EMPNO;
const [year, month] = String(process.env.MONTH || "").split("-").map(Number);

(async () => {
    if (!empNo || !year || !month) throw new Error("set EMPNO and MONTH=YYYY-MM");
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 0, 23, 59, 59, 999);
    const read = () => prisma.attendanceRecord.findMany({ where: { employeeId: empNo, date: { gte: from, lte: to } }, select: { id: true, date: true, penalty: true, overtimeHours: true } });
    const before = new Map((await read()).map((r) => [r.id, r]));
    await recomputePenalties([empNo], { from, to });
    await refreshOvertime([empNo], from, to);
    let changed = 0;
    for (const r of await read()) {
        const old = before.get(r.id);
        if (!old || (old.penalty === r.penalty && Math.abs((old.overtimeHours ?? 0) - (r.overtimeHours ?? 0)) < 0.001)) continue;
        changed++;
        await prisma.auditLog.create({ data: { action: "Attendance judged again as night shift (owner's instruction, 05/12/2026)", moduleName: "HRMS.Attendance", recordId: r.id, targetEmpno: empNo, entityType: "AttendanceRecord", entityId: r.id, previousValue: { penalty: old.penalty, overtimeHours: old.overtimeHours }, newValue: { penalty: r.penalty, overtimeHours: r.overtimeHours } } });
    }
    const period = await loadPayPeriod(month, year);
    const pf = await prisma.policyConfig.findMany({ select: { key: true, value: true } });
    let next = null;
    await refreshStoredPayslip(empNo, month, year, period, pf, { dryRun: true, out: (x) => { next = x; } });
    const saved = await prisma.payslip.findFirst({ where: { empNo, payMonth: month, payYear: year } });
    console.log("days changed", changed);
    console.log("RESULT saved net", saved && Math.round(saved.netPayable), "| would now be", next && Math.round(next.netPayable), "| OT hours", next && next.otHours, "| days lost", next && next.lopDays);
    await prisma.$disconnect();
    process.exit(0);
})().catch((e) => { console.error(String((e && e.message) || e).replace(/postgres[a-z]*:\/\/\S+/g, "<address>")); process.exit(1); });
