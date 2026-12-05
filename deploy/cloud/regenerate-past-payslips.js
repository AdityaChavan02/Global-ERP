// One-time, on the owner's instruction of 2026-12-05: saved payslips are worked out again from current attendance and
// today's rules, so My HR shows the right amounts. Runs inside the server image against the database in DATABASE_URL.
// Nothing is deleted and nothing is emailed: each changed payslip's old figures are written to the audit log.
//   APPLY=1          save (without it, only the list is printed)
//   REJUDGE_FROM=    India date from which day cuts are re-judged first (default 2026-11-01)
//   HOLD=            comma list of EMPNO:YYYY-MM left exactly as they are
const path = "/app/dist";
const prisma = require(path + "/prisma/client").default;
const { recomputePenalties } = require(path + "/services/attendancePenalty.service");
const { loadPayPeriod, refreshStoredPayslip } = require(path + "/services/payslipRefresh.service");

const apply = process.env.APPLY === "1";
const from = process.env.REJUDGE_FROM || "2026-11-01";
const hold = new Set((process.env.HOLD || "").split(",").map((s) => s.trim()).filter(Boolean));

(async () => {
    if (apply) {
        const people = await prisma.employee.findMany({ select: { EMPNO: true } });
        const r = await recomputePenalties(people.map((p) => p.EMPNO), { from: new Date(`${from}T00:00:00+05:30`), to: new Date() });
        console.log("day cuts changed", r.changed);
    }
    const pf = await prisma.policyConfig.findMany({ select: { key: true, value: true } });
    const months = await prisma.payslip.groupBy({ by: ["payYear", "payMonth"], orderBy: [{ payYear: "asc" }, { payMonth: "asc" }] });
    let saved = 0;
    for (const { payYear, payMonth } of months) {
        const m = `${payYear}-${String(payMonth).padStart(2, "0")}`;
        const rows = await prisma.payslip.findMany({ where: { payYear, payMonth }, orderBy: { empNo: "asc" } });
        const period = await loadPayPeriod(payMonth, payYear);
        if (!period) throw new Error("no pay period for " + m);
        let before = 0, after = 0;
        for (const row of rows) {
            let next = null;
            await refreshStoredPayslip(row.empNo, payMonth, payYear, period, pf, { dryRun: true, out: (x) => { next = x; } });
            before += row.netPayable;
            const held = hold.has(`${row.empNo}:${m}`);
            const changed = next ? Object.keys(next).filter((k) => typeof next[k] === "number" && Math.abs(next[k] - Number(row[k] ?? 0)) >= 0.01) : [];
            after += held || !next ? row.netPayable : next.netPayable;
            if (!next || !changed.length) continue;
            if (Math.abs(next.netPayable - row.netPayable) >= 1) console.log(`ROW,${m},${row.empNo},${row.employeeName.trim()},${Math.round(row.netPayable)},${Math.round(next.netPayable)}${held ? ",HELD" : ""}`);
            if (held || !apply) continue;
            const old = Object.fromEntries(Object.keys(next).map((k) => [k, row[k] ?? null]));
            await prisma.$transaction([
                prisma.auditLog.create({ data: { action: "Payslip regenerated (owner's instruction, 05/12/2026)", moduleName: "HRMS.Payroll", recordId: row.id, targetEmpno: row.empNo, entityType: "Payslip", entityId: row.id, previousValue: old, newValue: next } }),
                prisma.payslip.update({ where: { id: row.id }, data: next }),
            ]);
            saved++;
        }
        console.log(`TOTAL,${m},${rows.length},${Math.round(before)},${Math.round(after)}`);
    }
    console.log(apply ? `saved ${saved} payslips` : "nothing saved (preview)");
    await prisma.$disconnect();
    process.exit(0);
})().catch((e) => { console.error(String(e && e.message || e).replace(/postgres[a-z]*:\/\/\S+/g, "<address>")); process.exit(1); });
