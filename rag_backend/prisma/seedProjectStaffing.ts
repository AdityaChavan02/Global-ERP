/**
 * Seeds the four named construction projects (CEAT Nagpur, M&M Nagpur,
 * M&M Chakan, Prologis KV), sample employee staffing across them (AS####
 * EMPNO format), and billing/collection figures. Safe to run against either
 * the local hrms-scratch-pg container (for review) or production (once
 * explicitly confirmed) — refuses to run if DATABASE_URL is unset.
 *
 * Run with both DATABASE_URL and DIRECT_URL set explicitly:
 *   DATABASE_URL="..." DIRECT_URL="..." npx ts-node prisma/seedProjectStaffing.ts
 */
import { PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcrypt";

const url = process.env.DATABASE_URL ?? "";
if (!url) {
    throw new Error("DATABASE_URL is not set. Refusing to run without an explicit target database.");
}

const prisma = new PrismaClient();

const PROJECTS = [
    { srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", architecture: 51, structural: 164, mechanical: 141, electrical: 74, pheFf: 15, totalDrawings: 445 },
    { srNo: 2, projectId: "1007", projectName: "M&M Nagpur", architecture: 27, structural: 39, mechanical: 30, electrical: 75, pheFf: 20, totalDrawings: 191 },
    { srNo: 3, projectId: "1006", projectName: "M&M Chakan", architecture: 16, structural: 28, mechanical: 7, electrical: 35, pheFf: 16, totalDrawings: 102 },
    { srNo: 4, projectId: "1008", projectName: "Prologis KV", architecture: 22, structural: 45, mechanical: 18, electrical: 30, pheFf: 12, totalDrawings: 127 },
];

const EMPLOYEES = [
    { suffix: "1001", name: "Rohit Sharma", designation: "Lead Architect", department: "Architecture", projectId: "1002", role: "Lead Architect", email: "rohit.sharma.demo@example.test" },
    { suffix: "1002", name: "Arjun Mehta", designation: "Lead Structural Engineer", department: "Structural", projectId: "1002", role: "Lead Structural Engineer", email: "arjun.mehta.demo@example.test" },
    { suffix: "1003", name: "Pooja Nair", designation: "Electrical Engineer", department: "Electrical", projectId: "1007", role: "Electrical Engineer", email: "pooja.nair.demo@example.test" },
    { suffix: "1004", name: "Karan Singh", designation: "Mechanical Engineer", department: "Mechanical", projectId: "1006", role: "Mechanical Engineer", email: "karan.singh.demo@example.test" },
    { suffix: "1005", name: "Amit Patel", designation: "PHE & FF Engineer", department: "Plumbing", projectId: "1008", role: "PHE & FF Engineer", email: "amit.patel.demo@example.test" },
];

const BILLING = [
    { projectId: "1002", location: "Nagpur, Maharashtra", portfolio: "Design", openingOrder: 45000000, currentOpenOrder: 32000000, status: "On Track" },
    { projectId: "1007", location: "Nagpur, Maharashtra", portfolio: "Design", openingOrder: 28000000, currentOpenOrder: 19500000, status: "On Track" },
    { projectId: "1006", location: "Chakan, Maharashtra", portfolio: "Design", openingOrder: 15000000, currentOpenOrder: 15000000, status: "At Risk" },
    { projectId: "1008", location: "Kalamboli, Maharashtra", portfolio: "Design", openingOrder: 21000000, currentOpenOrder: 12000000, status: "On Track" },
];

const MONTHS = ["Apr-26", "May-26", "Jun-26", "Jul-26"];

async function main() {
    for (const p of PROJECTS) {
        await prisma.pmgProject.upsert({
            where: { projectId: p.projectId },
            create: p,
            update: { projectName: p.projectName },
        });
    }

    const passwordHash = await bcrypt.hash("Test1234!", 10);
    for (const e of EMPLOYEES) {
        const empno = `AS${e.suffix}`;
        await prisma.employee.upsert({
            where: { EMPNO: empno },
            create: {
                EMPNO: empno,
                name: e.name,
                designation: e.designation,
                department: e.department,
                presentEmail: e.email,
                status: "ACTIVE",
                employmentType: "PERMANENT",
                dateOfJoining: new Date("2024-01-15"),
            },
            update: {},
        });
        await prisma.user.upsert({
            where: { email: e.email },
            create: { employee_id: empno, username: e.name, email: e.email, password_hash: passwordHash, role: Role.EMPLOYEE },
            update: { employee_id: empno },
        });
        await prisma.pmgProjectAssignment.upsert({
            where: { employeeId_projectId: { employeeId: empno, projectId: e.projectId } },
            create: { employeeId: empno, projectId: e.projectId, role: e.role },
            update: { role: e.role },
        });
        for (const leaveType of ["CL", "SL", "EL"] as const) {
            await prisma.leaveBalance.upsert({
                where: { employeeId_leaveType: { employeeId: empno, leaveType } },
                create: { employeeId: empno, leaveType, accrued: leaveType === "EL" ? 18 : 6, used: 0, pending: 0, carriedForward: 0 },
                update: {},
            });
        }
    }

    for (const b of BILLING) {
        const existing = await prisma.pmgBillingCollectionEntry.findFirst({ where: { projectId: b.projectId } });
        const entry = existing
            ? await prisma.pmgBillingCollectionEntry.update({
                  where: { id: existing.id },
                  data: { location: b.location, portfolio: b.portfolio, openingOrder: b.openingOrder, currentOpenOrder: b.currentOpenOrder, status: b.status },
              })
            : await prisma.pmgBillingCollectionEntry.create({
                  data: {
                      projectId: b.projectId,
                      projectName: PROJECTS.find((p) => p.projectId === b.projectId)!.projectName,
                      location: b.location,
                      portfolio: b.portfolio,
                      openingOrder: b.openingOrder,
                      currentOpenOrder: b.currentOpenOrder,
                      status: b.status,
                  },
              });

        for (const [i, month] of MONTHS.entries()) {
            const isActual = i < 2;
            const billingAmount = 3000000 + i * 500000;
            const collectionAmount = billingAmount * 0.85;
            await prisma.pmgBillingCollectionMonth.upsert({
                where: { entryId_metric_month: { entryId: entry.id, metric: "billing", month } },
                create: { entryId: entry.id, metric: "billing", month, amount: billingAmount, isActual },
                update: { amount: billingAmount, isActual },
            });
            await prisma.pmgBillingCollectionMonth.upsert({
                where: { entryId_metric_month: { entryId: entry.id, metric: "collection", month } },
                create: { entryId: entry.id, metric: "collection", month, amount: collectionAmount, isActual },
                update: { amount: collectionAmount, isActual },
            });
        }
    }

    console.log("Seeded 4 projects, 5 demo employees (AS1001-AS1005, password Test1234!), staffing, and billing/collection data.");
}

main().finally(() => prisma.$disconnect());
