/**
 * One-off: remove the pure-demo employees (AS9001-AS9020 "Rohit Sharma"
 * etc. + two junk rows) and everything that hangs off them, so the
 * Employee master shows only real staff once the DigiSME import runs.
 *
 * KEEPS the 13 EMP_*_01 role/login accounts (hr@globalerp.com, admin@globalerp.com,
 * ...) - they are the only way into the product right now.
 *
 * Dry-run by default. To actually delete:
 *   swap rag_backend/.env DATABASE_URL/DIRECT_URL to point at the target DB,
 *   verify the log line prints that host, then:
 *     npx ts-node prisma/purgeHrmsDemoData.ts --commit
 *   restore .env afterwards.
 *
 * All deletes run in ONE transaction: either everything goes or nothing.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_EMPNOS = [
    ...Array.from({ length: 20 }, (_, i) => `AS${9001 + i}`), // AS9001 .. AS9020
    "EMP-10290",
    "EMP-1788418035730",
];

// child table -> the column(s) that reference Employee.EMPNO
const CHILD_TABLES: { table: string; cols: string[] }[] = [
    { table: "hr_attendance_records", cols: ["employee_id"] },
    { table: "hr_leave_balances", cols: ["employee_id"] },
    { table: "hr_leave_accrual_logs", cols: ["employee_id"] },
    { table: "hr_leave_applications", cols: ["employee_id"] },
    { table: "hr_comp_off_credits", cols: ["employee_id"] },
    { table: "hr_salary_structures", cols: ["employee_id"] },
    { table: "hr_approval_requests", cols: ["applicant_id"] },
    { table: "pmg_project_assignments", cols: ["employee_id"] },
    { table: "hr_notifications", cols: ["recipient_employee_id"] },
    { table: "hr_employee_documents", cols: ["employee_id"] },
    { table: "hr_policy_acknowledgments", cols: ["employee_id"] },
    { table: "hr_grievances", cols: ["employee_id", "assignee_empno"] },
    { table: "hr_reimbursements", cols: ["employee_id", "approver_empno"] },
    { table: "hr_biometric_enrollments", cols: ["employee_id"] },
    { table: '"AssetAssignment"', cols: ['"employeeId"'] },
];

async function main() {
    const commit = process.argv.includes("--commit");
    const dbHost = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").replace(/^.*@/, "").replace(/\/.*$/, "");
    console.log(`Target DB host: ${dbHost}`);
    console.log(`Mode: ${commit ? "COMMIT (will delete)" : "DRY RUN (no writes)"}`);

    const present = await prisma.employee.findMany({
        where: { EMPNO: { in: DEMO_EMPNOS } },
        select: { EMPNO: true, name: true },
    });
    console.log(`\nDemo employees found: ${present.length}/${DEMO_EMPNOS.length}`);
    present.forEach((e) => console.log(`  ${e.EMPNO}  ${e.name}`));
    if (present.length === 0) {
        console.log("Nothing to do.");
        return;
    }
    const empnos = present.map((e) => e.EMPNO);

    // Report child-row counts.
    console.log("\nChild rows that will be deleted:");
    let childTotal = 0;
    for (const { table, cols } of CHILD_TABLES) {
        const clause = cols.map((c) => `${c} = ANY($1)`).join(" OR ");
        const [{ count }] = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
            `SELECT count(*)::bigint AS count FROM ${table} WHERE ${clause}`, empnos,
        );
        if (Number(count) > 0) console.log(`  ${table}: ${count}`);
        childTotal += Number(count);
    }
    const userCount = await prisma.user.count({ where: { employee_id: { in: empnos } } });
    const managerRefs = await prisma.employee.count({ where: { reportingManagerId: { in: empnos } } });
    console.log(`  User (logins): ${userCount}`);
    console.log(`  Employee.reportingManagerId pointing here (will be nulled): ${managerRefs}`);
    console.log(`\nTotals: ${present.length} employees, ${userCount} users, ${childTotal} child rows.`);

    if (!commit) {
        console.log("\nDry run - no changes made. Re-run with --commit to delete.");
        return;
    }

    await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
            `UPDATE "Employee" SET "reportingManagerId" = NULL WHERE "reportingManagerId" = ANY($1)`, empnos,
        );
        for (const { table, cols } of CHILD_TABLES) {
            const clause = cols.map((c) => `${c} = ANY($1)`).join(" OR ");
            await tx.$executeRawUnsafe(`DELETE FROM ${table} WHERE ${clause}`, empnos);
        }
        // hr_biometric_punches keeps the raw row (audit) but drops the link.
        await tx.$executeRawUnsafe(
            `UPDATE hr_biometric_punches SET employee_id = NULL WHERE employee_id = ANY($1)`, empnos,
        );
        await tx.$executeRawUnsafe(`DELETE FROM "User" WHERE employee_id = ANY($1)`, empnos);
        await tx.$executeRawUnsafe(`DELETE FROM "Employee" WHERE "EMPNO" = ANY($1)`, empnos);
    });

    const left = await prisma.employee.count();
    const usersLeft = await prisma.user.count();
    console.log(`\nDone. Employee rows now: ${left}, User rows now: ${usersLeft}.`);
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
