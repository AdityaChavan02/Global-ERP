/**
 * Comprehensive HRMS demo/visualization data.
 *
 * Production currently has ZERO Employee rows, which means every HRMS
 * self-service page (My Leave, My Attendance, My Documents, My Salary, My
 * Payslips, Company Policies) is empty even for the real login accounts,
 * since they all key off Employee.EMPNO. This script:
 *
 *   1. Creates an Employee record for each of the 13 existing login
 *      accounts (hr@globalerp.com, admin@globalerp.com, ...) so self-service
 *      pages work when you log in as yourself.
 *   2. Creates ~20 additional pure-demo employees (EMPNO AS9001-AS9020,
 *      clearly tagged) spread across every department, several reporting
 *      to the matching department's real HOD account.
 *   3. Populates every HRMS feature for all of the above: leave balances,
 *      leave applications (approved/pending/rejected), a month of
 *      attendance punches (with a few red days), salary structures,
 *      payslips (3 months), employee documents (self-contained PDF data
 *      URIs, no external storage dependency), grievances, project
 *      staffing + billing/collection on the 4 named PMG projects, company
 *      policy documents + acknowledgments, offer letters, and a few
 *      notifications for the HR account.
 *
 * Idempotent for the parts that matter (employees, leave balances, salary
 * structures, project assignments, billing months) via upsert/skip-if-
 * exists checks. Leave applications / attendance / documents / grievances
 * are guarded by a `createdBy: "seed-demo"` / filename marker so re-running
 * does not pile up duplicates.
 *
 * Run with DATABASE_URL / DIRECT_URL already set in the environment:
 *   npx ts-node prisma/seedHrmsDemoData.ts
 */
import { PrismaClient, Role, Gender, EmploymentType, LeaveType, LeaveApplicationStatus, EmployeeDocumentType, AttendancePenalty, GrievanceStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { createHash } from "crypto";

const url = process.env.DATABASE_URL ?? "";
if (!url) {
  throw new Error("DATABASE_URL is not set. Refusing to run without an explicit target database.");
}

const prisma = new PrismaClient();

const SEED_MARKER = "seed-demo";

// ─── Tiny self-contained PDF generator (no external storage dependency) ───
function makePdfDataUri(lines: string[]): { dataUri: string; hash: string; bytes: number } {
  const escape = (s: string) => s.replace(/([\\()])/g, "\\$1");
  const contentLines = lines.map((l, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 50 ${740 - i * 22} Td (${escape(l)}) Tj ET`).join("\n");
  const objects: Record<number, string> = {};
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Kids [3 0 R] /Count 1 >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`;
  objects[4] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  objects[5] = `<< /Length ${Buffer.byteLength(contentLines)} >>\nstream\n${contentLines}\nendstream`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 1; i <= 5; i++) {
    offsets[i] = Buffer.byteLength(pdf, "latin1");
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const buf = Buffer.from(pdf, "latin1");
  const hash = createHash("sha256").update(buf).digest("hex");
  return { dataUri: `data:application/pdf;base64,${buf.toString("base64")}`, hash, bytes: buf.length };
}

// ─── Roster: the 13 real login accounts get an Employee record each ───
const REAL_ACCOUNTS = [
  { empno: "EMP_HR_01", name: "HR Manager", department: "HR", designation: "HR Manager", email: "hr@globalerp.com" },
  { empno: "EMP_ADMIN_01", name: "Admin Manager", department: "Admin", designation: "Admin Manager", email: "admin@globalerp.com" },
  { empno: "EMP_EXPORT_01", name: "Export Manager", department: "Export", designation: "Export Manager", email: "export@globalerp.com" },
  { empno: "EMP_FINANCE_01", name: "Finance Manager", department: "Finance", designation: "Finance Manager", email: "finance@globalerp.com" },
  { empno: "EMP_PMG_01", name: "PMG Manager", department: "PMG", designation: "PMG Manager", email: "pmg@globalerp.com" },
  { empno: "EMP_DELIVERY_01", name: "Delivery Head", department: "Delivery Head", designation: "Delivery Head", email: "delivery@globalerp.com" },
  { empno: "EMP_PROC_01", name: "Procurement Admin", department: "Procurement", designation: "Procurement Admin", email: "procurement@globalerp.com" },
  { empno: "EMP_STRUCT_01", name: "Structural HOD", department: "Structural", designation: "Structural HOD", email: "structural@globalerp.com" },
  { empno: "EMP_ARCH_01", name: "Architecture HOD", department: "Architectural", designation: "Architecture HOD", email: "architecture@globalerp.com" },
  { empno: "EMP_ARCH_02", name: "Architecture HOD (Alt)", department: "Architectural", designation: "Architecture HOD", email: "arch@globalerp.com" },
  { empno: "EMP_MECH_01", name: "Mechanical HOD", department: "Mechanical", designation: "Mechanical HOD", email: "mechanical@globalerp.com" },
  { empno: "EMP_ELEC_01", name: "Electrical HOD", department: "Electrical", designation: "Electrical HOD", email: "electrical@globalerp.com" },
  { empno: "EMP_PLUMB_01", name: "Plumbing & FF HOD", department: "Plumbing & FF", designation: "Plumbing & FF HOD", email: "plumbing@globalerp.com" },
];

// ─── Pure-demo employees, clearly tagged AS9xxx, reporting to the real HOD ───
const DEMO_EMPLOYEES = [
  { empno: "AS9001", name: "Rohit Sharma", department: "Architectural", designation: "Lead Architect", manager: "EMP_ARCH_01", gender: Gender.MALE },
  { empno: "AS9002", name: "Ananya Iyer", department: "Architectural", designation: "Architect", manager: "EMP_ARCH_01", gender: Gender.FEMALE },
  { empno: "AS9003", name: "Arjun Mehta", department: "Structural", designation: "Lead Structural Engineer", manager: "EMP_STRUCT_01", gender: Gender.MALE },
  { empno: "AS9004", name: "Divya Reddy", department: "Structural", designation: "Structural Engineer", manager: "EMP_STRUCT_01", gender: Gender.FEMALE },
  { empno: "AS9005", name: "Karan Singh", department: "Mechanical", designation: "Mechanical Engineer", manager: "EMP_MECH_01", gender: Gender.MALE },
  { empno: "AS9006", name: "Sneha Kulkarni", department: "Mechanical", designation: "HVAC Design Engineer", manager: "EMP_MECH_01", gender: Gender.FEMALE },
  { empno: "AS9007", name: "Pooja Nair", department: "Electrical", designation: "Electrical Engineer", manager: "EMP_ELEC_01", gender: Gender.FEMALE },
  { empno: "AS9008", name: "Rahul Deshmukh", department: "Electrical", designation: "Electrical Design Engineer", manager: "EMP_ELEC_01", gender: Gender.MALE },
  { empno: "AS9009", name: "Amit Patel", department: "Plumbing & FF", designation: "PHE & FF Engineer", manager: "EMP_PLUMB_01", gender: Gender.MALE },
  { empno: "AS9010", name: "Meera Joshi", department: "Plumbing & FF", designation: "Fire Fighting Engineer", manager: "EMP_PLUMB_01", gender: Gender.FEMALE },
  { empno: "AS9011", name: "Vikram Rao", department: "PMG", designation: "Project Coordinator", manager: "EMP_PMG_01", gender: Gender.MALE },
  { empno: "AS9012", name: "Nisha Kapoor", department: "PMG", designation: "Project Scheduler", manager: "EMP_PMG_01", gender: Gender.FEMALE },
  { empno: "AS9013", name: "Sanjay Verma", department: "Finance", designation: "Accounts Executive", manager: "EMP_FINANCE_01", gender: Gender.MALE },
  { empno: "AS9014", name: "Priya Menon", department: "Finance", designation: "Payroll Executive", manager: "EMP_FINANCE_01", gender: Gender.FEMALE },
  { empno: "AS9015", name: "Deepak Chawla", department: "Procurement", designation: "Procurement Executive", manager: "EMP_PROC_01", gender: Gender.MALE },
  { empno: "AS9016", name: "Ritu Bhatia", department: "Export", designation: "Export Documentation Executive", manager: "EMP_EXPORT_01", gender: Gender.FEMALE },
  { empno: "AS9017", name: "Manish Agarwal", department: "Admin", designation: "Admin Executive", manager: "EMP_ADMIN_01", gender: Gender.MALE },
  { empno: "AS9018", name: "Kavita Pillai", department: "HR", designation: "HR Executive", manager: "EMP_HR_01", gender: Gender.FEMALE },
  { empno: "AS9019", name: "Suresh Nair", department: "Delivery Head", designation: "Site Delivery Manager", manager: "EMP_DELIVERY_01", gender: Gender.MALE },
  { empno: "AS9020", name: "Anjali Desai", department: "Architectural", designation: "Junior Architect", manager: "EMP_ARCH_01", gender: Gender.FEMALE },
];

const PROJECTS = [
  { srNo: 1, projectId: "1002", projectName: "CEAT Nagpur" },
  { srNo: 2, projectId: "1007", projectName: "M&M Nagpur" },
  { srNo: 3, projectId: "1006", projectName: "M&M Chakan" },
  { srNo: 4, projectId: "1008", projectName: "Prologis KV" },
];

const PROJECT_STAFFING: { empno: string; projectId: string; role: string }[] = [
  { empno: "AS9001", projectId: "1002", role: "Lead Architect" },
  { empno: "AS9003", projectId: "1002", role: "Lead Structural Engineer" },
  { empno: "AS9005", projectId: "1006", role: "Mechanical Engineer" },
  { empno: "AS9007", projectId: "1007", role: "Electrical Engineer" },
  { empno: "AS9009", projectId: "1008", role: "PHE & FF Engineer" },
  { empno: "AS9002", projectId: "1007", role: "Architect" },
  { empno: "AS9004", projectId: "1006", role: "Structural Engineer" },
  { empno: "AS9011", projectId: "1002", role: "Project Coordinator" },
  { empno: "AS9012", projectId: "1008", role: "Project Scheduler" },
  { empno: "AS9019", projectId: "1007", role: "Site Delivery Manager" },
];

const BILLING = [
  { projectId: "1002", location: "Nagpur, Maharashtra", openingOrder: 45000000, currentOpenOrder: 32000000, status: "On Track" },
  { projectId: "1007", location: "Nagpur, Maharashtra", openingOrder: 28000000, currentOpenOrder: 19500000, status: "On Track" },
  { projectId: "1006", location: "Chakan, Maharashtra", openingOrder: 15000000, currentOpenOrder: 15000000, status: "At Risk" },
  { projectId: "1008", location: "Kalamboli, Maharashtra", openingOrder: 21000000, currentOpenOrder: 12000000, status: "On Track" },
];
const BILLING_MONTHS = ["May-26", "Jun-26", "Jul-26", "Aug-26"];

function ctcForDesignation(designation: string): number {
  if (/HOD|Manager|Head|Lead/i.test(designation)) return 1800000 + Math.round(Math.random() * 400000);
  if (/Executive|Coordinator|Scheduler/i.test(designation)) return 650000 + Math.round(Math.random() * 150000);
  return 900000 + Math.round(Math.random() * 300000);
}

function buildSalaryBreakdown(ctcAnnual: number) {
  const basicAnnual = Math.round(ctcAnnual * 0.4);
  const hraAnnual = Math.round(basicAnnual * 0.5);
  const conveyanceAnnual = 19200;
  const medicalAnnual = 15000;
  const grossSoFar = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual;
  const flexiAnnual = Math.max(0, Math.round(ctcAnnual - grossSoFar - 21600 * 2 - basicAnnual * 0.0481));
  const grossAnnual = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual + flexiAnnual;
  const pfEmployeeAnnual = Math.min(21600, Math.round(basicAnnual * 0.12));
  const pfEmployerAnnual = pfEmployeeAnnual;
  const gratuityAnnual = Math.round(basicAnnual * 0.0481);
  const ptAnnual = 2500;
  const netAnnual = grossAnnual - ptAnnual - pfEmployeeAnnual;
  return { basicAnnual, hraAnnual, conveyanceAnnual, medicalAnnual, flexiAnnual, grossAnnual, ptAnnual, pfEmployeeAnnual, pfEmployerAnnual, gratuityAnnual, netAnnual };
}

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function workingDaysInRange(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const d = startOfDay(start);
  const endOfDay = startOfDay(end);
  while (d <= endOfDay) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) days.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return days;
}

async function main() {
  console.log("Seeding departments-to-name lookup not needed — using literal department names.");

  // ── 1. Employee records for the 13 real login accounts ──
  for (const acc of REAL_ACCOUNTS) {
    await prisma.employee.upsert({
      where: { EMPNO: acc.empno },
      create: {
        EMPNO: acc.empno,
        name: acc.name,
        department: acc.department,
        designation: acc.designation,
        presentEmail: acc.email,
        status: "ACTIVE",
        employmentType: EmploymentType.PERMANENT,
        dateOfJoining: new Date("2023-04-01"),
        ctcPA: String(ctcForDesignation(acc.designation)),
      },
      update: {},
    });
  }
  console.log(`Ensured ${REAL_ACCOUNTS.length} real-account Employee records.`);

  // ── 2. Pure-demo employees ──
  for (const emp of DEMO_EMPLOYEES) {
    await prisma.employee.upsert({
      where: { EMPNO: emp.empno },
      create: {
        EMPNO: emp.empno,
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        gender: emp.gender,
        reportingManagerId: emp.manager,
        presentEmail: `${emp.name.toLowerCase().replace(/\s+/g, ".")}.demo@example.test`,
        presentMobile: "9800000000",
        status: "ACTIVE",
        employmentType: EmploymentType.PERMANENT,
        dateOfJoining: new Date(2023, Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 27)),
      },
      update: {},
    });
  }
  console.log(`Ensured ${DEMO_EMPLOYEES.length} demo Employee records (AS9001-AS9020).`);

  const allEmployeeIds = [...REAL_ACCOUNTS.map((a) => a.empno), ...DEMO_EMPLOYEES.map((e) => e.empno)];

  // ── 3. Login access for demo employees (so they can be used to log in and see the self-service side) ──
  const demoPasswordHash = await bcrypt.hash("Test1234!", 10);
  for (const emp of DEMO_EMPLOYEES) {
    const email = `${emp.name.toLowerCase().replace(/\s+/g, ".")}.demo@example.test`;
    await prisma.user.upsert({
      where: { email },
      create: { employee_id: emp.empno, username: emp.name, email, password_hash: demoPasswordHash, role: Role.EMPLOYEE },
      update: { employee_id: emp.empno },
    });
  }
  console.log("Ensured login access for demo employees (password: Test1234!).");

  // ── 4. Leave balances for everyone ──
  for (const empno of allEmployeeIds) {
    for (const leaveType of [LeaveType.CL, LeaveType.SL, LeaveType.EL] as const) {
      const accrued = leaveType === LeaveType.EL ? 18 : leaveType === LeaveType.SL ? 8 : 6;
      const used = Math.floor(Math.random() * (accrued / 2));
      await prisma.leaveBalance.upsert({
        where: { employeeId_leaveType: { employeeId: empno, leaveType } },
        create: { employeeId: empno, leaveType, accrued, used, pending: 0, carriedForward: 0 },
        update: {},
      });
    }
  }
  console.log("Seeded leave balances (CL/SL/EL) for every employee.");

  // ── 5. Leave applications (approved past + pending upcoming + a few rejected) ──
  const existingApplications = await prisma.leaveApplication.count({ where: { createdBy: SEED_MARKER } });
  if (existingApplications === 0) {
    let i = 0;
    for (const empno of allEmployeeIds) {
      const pastStart = new Date();
      pastStart.setDate(pastStart.getDate() - 20 - (i % 10));
      const pastEnd = new Date(pastStart);
      pastEnd.setDate(pastEnd.getDate() + 1);
      await prisma.leaveApplication.create({
        data: {
          employeeId: empno,
          leaveType: i % 3 === 0 ? LeaveType.SL : LeaveType.CL,
          startDate: pastStart,
          endDate: pastEnd,
          reason: "Personal work",
          status: LeaveApplicationStatus.APPROVED,
          appliedAt: pastStart,
          decidedAt: pastStart,
          createdBy: SEED_MARKER,
        },
      });

      const futureStart = new Date();
      futureStart.setDate(futureStart.getDate() + 3 + (i % 7));
      const futureEnd = new Date(futureStart);
      futureEnd.setDate(futureEnd.getDate() + (i % 3));
      await prisma.leaveApplication.create({
        data: {
          employeeId: empno,
          leaveType: LeaveType.EL,
          startDate: futureStart,
          endDate: futureEnd,
          reason: "Planned time off",
          status: LeaveApplicationStatus.PENDING,
          appliedAt: new Date(),
          createdBy: SEED_MARKER,
        },
      });

      if (i % 5 === 0) {
        const rejStart = new Date();
        rejStart.setDate(rejStart.getDate() - 40);
        const rejEnd = new Date(rejStart);
        await prisma.leaveApplication.create({
          data: {
            employeeId: empno,
            leaveType: LeaveType.CL,
            startDate: rejStart,
            endDate: rejEnd,
            reason: "Clashed with project deadline",
            status: LeaveApplicationStatus.REJECTED,
            appliedAt: rejStart,
            decidedAt: rejStart,
            createdBy: SEED_MARKER,
          },
        });
      }
      i++;
    }
    console.log("Seeded leave applications (approved / pending / rejected) for every employee.");
  } else {
    console.log("Leave applications already seeded, skipping.");
  }

  // ── 6. Attendance: last 15 working days for every employee ──
  const attEnd = new Date();
  const attStart = new Date();
  attStart.setDate(attStart.getDate() - 21);
  const workDays = workingDaysInRange(attStart, attEnd).slice(-15);
  let empIndex = 0;
  for (const empno of allEmployeeIds) {
    const isLateProne = empIndex % 6 === 0; // a handful of employees run late, for realistic red-day counts
    let redDayCount = 0;
    for (const day of workDays) {
      const existing = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: empno, date: day } } });
      if (existing) continue;
      const late = isLateProne && Math.random() < 0.4;
      const punchIn = new Date(day);
      punchIn.setHours(late ? 10 : 9, late ? 15 : Math.floor(Math.random() * 20), 0, 0);
      const punchOut = new Date(day);
      punchOut.setHours(18, 30 + Math.floor(Math.random() * 25), 0, 0);
      const hoursWorked = (punchOut.getTime() - punchIn.getTime()) / 3600000;
      const isRedDay = late;
      if (isRedDay) redDayCount++;
      let penalty: AttendancePenalty = AttendancePenalty.NONE;
      if (redDayCount === 4) penalty = AttendancePenalty.HALF_DAY;
      if (redDayCount >= 6) penalty = AttendancePenalty.FULL_DAY;
      await prisma.attendanceRecord.create({
        data: {
          employeeId: empno,
          date: day,
          punchIn,
          punchOut,
          hoursWorked,
          isLate: late,
          isShortHours: false,
          isRedDay,
          penalty,
        },
      });
    }
    empIndex++;
  }
  console.log("Seeded ~15 working days of attendance for every employee.");

  // ── 7. Salary structures ──
  for (const empno of allEmployeeIds) {
    const existing = await prisma.salaryStructure.findFirst({ where: { employeeId: empno } });
    if (existing) continue;
    const account = REAL_ACCOUNTS.find((a) => a.empno === empno);
    const demo = DEMO_EMPLOYEES.find((d) => d.empno === empno);
    const designation = account?.designation ?? demo?.designation ?? "Employee";
    const ctcAnnual = ctcForDesignation(designation);
    const breakdown = buildSalaryBreakdown(ctcAnnual);
    await prisma.salaryStructure.create({
      data: {
        employeeId: empno,
        ctcAnnual,
        ...breakdown,
        esiApplicable: false,
        esiEmployeeAnnual: 0,
        esiEmployerAnnual: 0,
        effectiveFrom: new Date("2023-04-01"),
        revisionReason: "Initial structure",
        createdBy: SEED_MARKER,
      },
    });
  }
  console.log("Seeded salary structures for every employee.");

  // ── 8. Payslips: 3 months per employee ──
  const now = new Date();
  const payMonths: { month: number; year: number }[] = [0, 1, 2].map((back) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  });
  for (const empno of allEmployeeIds) {
    const salary = await prisma.salaryStructure.findFirst({ where: { employeeId: empno }, orderBy: { effectiveFrom: "desc" } });
    if (!salary) continue;
    const account = REAL_ACCOUNTS.find((a) => a.empno === empno);
    const demo = DEMO_EMPLOYEES.find((d) => d.empno === empno);
    const name = account?.name ?? demo?.name ?? empno;
    const department = account?.department ?? demo?.department ?? null;
    const designation = account?.designation ?? demo?.designation ?? null;
    for (const { month, year } of payMonths) {
      const existing = await prisma.payslip.findUnique({ where: { empNo_payMonth_payYear: { empNo: empno, payMonth: month, payYear: year } } });
      if (existing) continue;
      const totalDays = 26;
      const lopDays = 0;
      const paidDays = totalDays - lopDays;
      const basicSalary = Math.round(salary.basicAnnual / 12);
      const hra = Math.round(salary.hraAnnual / 12);
      const conveyance = Math.round(salary.conveyanceAnnual / 12);
      const medicalAllowance = Math.round(salary.medicalAnnual / 12);
      const flexiAllowance = Math.round(salary.flexiAnnual / 12);
      const grossEarnings = basicSalary + hra + conveyance + medicalAllowance + flexiAllowance;
      const epf = Math.round(salary.pfEmployeeAnnual / 12);
      const pt = Math.round(salary.ptAnnual / 12);
      const esi = 0;
      const tds = 0;
      const totalDeductions = epf + pt + esi + tds;
      const employerEpf = Math.round(salary.pfEmployerAnnual / 12);
      const employerEsi = 0;
      await prisma.payslip.create({
        data: {
          empNo: empno,
          employeeName: name,
          designation,
          department,
          payMonth: month,
          payYear: year,
          totalDays,
          lopDays,
          paidDays,
          annualCtc: salary.ctcAnnual,
          basicSalary,
          hra,
          conveyance,
          medicalAllowance,
          flexiAllowance,
          grossEarnings,
          epf,
          pt,
          esi,
          tds,
          totalDeductions,
          employerEpf,
          employerEsi,
          netPayable: grossEarnings - totalDeductions,
          generatedBy: SEED_MARKER,
        },
      });
    }
  }
  console.log("Seeded 3 months of payslips for every employee.");

  // ── 9. Employee documents (self-contained PDFs) ──
  const existingDocs = await prisma.employeeDocument.count({ where: { uploadedBy: SEED_MARKER } });
  if (existingDocs === 0) {
    for (const empno of allEmployeeIds) {
      const account = REAL_ACCOUNTS.find((a) => a.empno === empno);
      const demo = DEMO_EMPLOYEES.find((d) => d.empno === empno);
      const name = account?.name ?? demo?.name ?? empno;
      const idProof = makePdfDataUri(["ID Proof (Demo)", `Employee: ${name}`, `EMPNO: ${empno}`, "This is placeholder demo content."]);
      await prisma.employeeDocument.create({
        data: {
          employeeId: empno,
          documentType: EmployeeDocumentType.ID_PROOF,
          filename: `${empno}-id-proof-demo.pdf`,
          storagePath: `demo/${empno}/id-proof.pdf`,
          downloadURL: idProof.dataUri,
          size: idProof.bytes,
          mimeType: "application/pdf",
          uploadedBy: SEED_MARKER,
        },
      });
      const offerLetter = makePdfDataUri(["Offer Letter (Demo)", `Employee: ${name}`, `EMPNO: ${empno}`, "This is placeholder demo content."]);
      await prisma.employeeDocument.create({
        data: {
          employeeId: empno,
          documentType: EmployeeDocumentType.OFFER_LETTER,
          filename: `${empno}-offer-letter-demo.pdf`,
          storagePath: `demo/${empno}/offer-letter.pdf`,
          downloadURL: offerLetter.dataUri,
          size: offerLetter.bytes,
          mimeType: "application/pdf",
          uploadedBy: SEED_MARKER,
        },
      });
    }
    console.log("Seeded 2 documents per employee (ID Proof + Offer Letter).");
  } else {
    console.log("Employee documents already seeded, skipping.");
  }

  // ── 10. Grievances (a spread of statuses, not one per employee) ──
  const existingGrievances = await prisma.grievance.count({ where: { resolution: { contains: SEED_MARKER } } });
  const grievanceSeeds = [
    { empno: "AS9006", subject: "Laptop not issued", status: GrievanceStatus.OPEN },
    { empno: "AS9013", subject: "Payslip amount mismatch", status: GrievanceStatus.IN_PROGRESS },
    { empno: "AS9008", subject: "Reimbursement pending for 2 months", status: GrievanceStatus.OPEN },
    { empno: "AS9002", subject: "Access card not working", status: GrievanceStatus.RESOLVED },
    { empno: "AS9015", subject: "Incorrect leave balance shown", status: GrievanceStatus.CLOSED },
    { empno: "AS9017", subject: "Parking allocation issue", status: GrievanceStatus.IN_PROGRESS },
    { empno: "AS9010", subject: "Health insurance card not received", status: GrievanceStatus.OPEN },
    { empno: "EMP_STRUCT_01", subject: "Site allowance not credited", status: GrievanceStatus.RESOLVED },
  ];
  if (existingGrievances === 0) {
    for (const g of grievanceSeeds) {
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - Math.floor(Math.random() * 20));
      const slaDeadline = new Date(createdAt);
      slaDeadline.setDate(slaDeadline.getDate() + 7);
      const resolved = g.status === GrievanceStatus.RESOLVED || g.status === GrievanceStatus.CLOSED;
      await prisma.grievance.create({
        data: {
          employeeId: g.empno,
          subject: g.subject,
          description: `${g.subject} — reported via employee self-service portal.`,
          status: g.status,
          resolution: resolved ? `Resolved by HR. [${SEED_MARKER}]` : null,
          slaDeadline,
          createdAt,
          resolvedAt: resolved ? new Date() : null,
        },
      });
    }
    console.log(`Seeded ${grievanceSeeds.length} grievances across various statuses.`);
  } else {
    console.log("Grievances already seeded, skipping.");
  }

  // ── 11. PMG project staffing + billing/collection ──
  for (const p of PROJECTS) {
    await prisma.pmgProject.upsert({ where: { projectId: p.projectId }, create: p, update: { projectName: p.projectName } });
  }
  for (const s of PROJECT_STAFFING) {
    await prisma.pmgProjectAssignment.upsert({
      where: { employeeId_projectId: { employeeId: s.empno, projectId: s.projectId } },
      create: { employeeId: s.empno, projectId: s.projectId, role: s.role },
      update: { role: s.role },
    });
  }
  console.log(`Staffed ${PROJECT_STAFFING.length} employees across the 4 named projects.`);

  for (const b of BILLING) {
    const existing = await prisma.pmgBillingCollectionEntry.findFirst({ where: { projectId: b.projectId } });
    const entry = existing
      ? await prisma.pmgBillingCollectionEntry.update({
          where: { id: existing.id },
          data: { location: b.location, openingOrder: b.openingOrder, currentOpenOrder: b.currentOpenOrder, status: b.status },
        })
      : await prisma.pmgBillingCollectionEntry.create({
          data: {
            projectId: b.projectId,
            projectName: PROJECTS.find((p) => p.projectId === b.projectId)!.projectName,
            location: b.location,
            portfolio: "Design",
            openingOrder: b.openingOrder,
            currentOpenOrder: b.currentOpenOrder,
            status: b.status,
          },
        });
    for (const [i, month] of BILLING_MONTHS.entries()) {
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
  console.log("Seeded billing/collection figures for the 4 named projects.");

  // ── 12. Company policy documents + acknowledgments ──
  const policySeeds = [
    { title: "Code of Conduct Policy", lines: ["Code of Conduct Policy", "All employees must act with integrity, respect, and professionalism.", "This is placeholder demo content."] },
    { title: "Leave & Attendance Policy", lines: ["Leave & Attendance Policy", "Details CL/SL/EL entitlements, comp-off, and the late-mark escalation ladder.", "This is placeholder demo content."] },
    { title: "IT & Data Security Policy", lines: ["IT & Data Security Policy", "Covers acceptable use, password hygiene, and data handling.", "This is placeholder demo content."] },
  ];
  const policyIds: string[] = [];
  for (const p of policySeeds) {
    const existing = await prisma.policyDocument.findFirst({ where: { title: p.title, isActive: true } });
    if (existing) {
      policyIds.push(existing.id);
      continue;
    }
    const { dataUri, hash, bytes } = makePdfDataUri(p.lines);
    const doc = await prisma.policyDocument.create({
      data: {
        title: p.title,
        version: 1,
        filename: `${p.title.replace(/\s+/g, "-").toLowerCase()}.pdf`,
        storagePath: `demo/policies/${p.title.replace(/\s+/g, "-").toLowerCase()}.pdf`,
        downloadURL: dataUri,
        contentHash: hash,
        isActive: true,
        uploadedBy: "EMP_HR_01",
      },
    });
    policyIds.push(doc.id);
    void bytes;
  }
  console.log(`Ensured ${policySeeds.length} active company policy documents.`);

  let ackCount = 0;
  for (const [idx, empno] of allEmployeeIds.entries()) {
    for (const [pIdx, policyId] of policyIds.entries()) {
      // Leave a realistic spread of "pending" acknowledgments rather than everyone signing everything.
      const shouldAck = (idx + pIdx) % 4 !== 0;
      if (!shouldAck) continue;
      const doc = await prisma.policyDocument.findUnique({ where: { id: policyId } });
      if (!doc) continue;
      const existingAck = await prisma.policyAcknowledgment.findUnique({
        where: { policyDocumentId_employeeId: { policyDocumentId: policyId, employeeId: empno } },
      });
      if (existingAck) continue;
      await prisma.policyAcknowledgment.create({
        data: {
          policyDocumentId: policyId,
          employeeId: empno,
          contentHashAtAcceptance: doc.contentHash,
          ipAddress: "127.0.0.1",
          userAgent: SEED_MARKER,
        },
      });
      ackCount++;
    }
  }
  console.log(`Seeded ${ackCount} policy acknowledgments (some employees intentionally left pending).`);

  // ── 13. Offer letters ──
  const existingOffers = await prisma.offerLetter.count({ where: { created_by: SEED_MARKER } });
  if (existingOffers === 0) {
    const offers = [
      { candidate_name: "Aakash Verma", candidate_email: "aakash.verma.demo@example.test", department: "Structural", designation: "Structural Engineer", annual_ctc: "800000", joining_date: "2026-09-01", sent_status: true },
      { candidate_name: "Bhavna Shah", candidate_email: "bhavna.shah.demo@example.test", department: "Architectural", designation: "Junior Architect", annual_ctc: "650000", joining_date: "2026-09-15", sent_status: true },
      { candidate_name: "Chirag Malhotra", candidate_email: "chirag.malhotra.demo@example.test", department: "Finance", designation: "Accounts Executive", annual_ctc: "600000", joining_date: "2026-10-01", sent_status: false },
      { candidate_name: "Divya Kapoor", candidate_email: "divya.kapoor.demo@example.test", department: "Electrical", designation: "Electrical Engineer", annual_ctc: "750000", joining_date: "2026-09-20", sent_status: false },
    ];
    for (const o of offers) {
      await prisma.offerLetter.create({ data: { ...o, created_by: SEED_MARKER } });
    }
    console.log(`Seeded ${offers.length} offer letters.`);
  } else {
    console.log("Offer letters already seeded, skipping.");
  }

  // ── 14. Notifications for the HR account ──
  const notifSeeds = [
    { title: "New leave application pending approval", body: "AS9020 has applied for Earned Leave.", type: "leave_pending", severity: "info", requiresAction: true, dedupeKey: "demo:notif:leave-pending" },
    { title: "Grievance requires attention", body: "A new grievance was raised: 'Laptop not issued'.", type: "grievance", severity: "warning", requiresAction: true, dedupeKey: "demo:notif:grievance" },
    { title: "Policy acknowledgment pending", body: "Several employees have not yet acknowledged the IT & Data Security Policy.", type: "policy", severity: "info", requiresAction: false, dedupeKey: "demo:notif:policy-pending" },
    { title: "Payslips generated", body: "This month's payslips have been generated for all active employees.", type: "payroll", severity: "info", requiresAction: false, dedupeKey: "demo:notif:payslips" },
  ];
  for (const n of notifSeeds) {
    await prisma.notification.upsert({
      where: { recipientEmployeeId_dedupeKey: { recipientEmployeeId: "EMP_HR_01", dedupeKey: n.dedupeKey } },
      create: { recipientEmployeeId: "EMP_HR_01", type: n.type, title: n.title, body: n.body, severity: n.severity, requiresAction: n.requiresAction, dedupeKey: n.dedupeKey },
      update: {},
    });
  }
  console.log("Seeded demo notifications for the HR account.");

  console.log("\nDone. Demo employees: AS9001-AS9020 (password: Test1234!). Real accounts now have working self-service data too.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
