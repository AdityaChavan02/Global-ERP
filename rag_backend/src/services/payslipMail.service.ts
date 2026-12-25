import { companyName } from "../config/companyName";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { PolicyConfigService } from "./policyConfig.service";
import { sendEmailDetailed, isValidEmail } from "./mailService";
import { renderPayslipPdf, PayslipPdfData } from "./payslipPdf.service";
import { buildAttendanceWorkbook, PayFigures } from "./attendanceMailWorkbook.service";
import { loadPayPeriod, regeneratePayslipsForMonth } from "./payslipRefresh.service";

/**
 * Who gets which payslip, and the email that carries it.
 *   - A person with their own email gets their payslip on their own email, in a mail to them alone.
 *   - A person with no email gets it on the department's shared mailbox, together with the other people of that
 *     department who have no email: one mail, every payslip attached as a PDF.
 *   - Contract workers are always handled by the department mailbox, whatever their record says.
 * Payslips go out from the finance address. Only payslips of the departments in scope are touched.
 */


const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MAX_PDFS_PER_MAIL = 25;

export interface MailPlanItem {
    empNo: string;
    name: string;
    department: string;
    contractWorker: boolean;
    route: "INDIVIDUAL" | "DEPARTMENT" | "BLOCKED";
    recipient: string | null;
    reason: string;
    alreadySent: boolean;
    /** Finance has checked this payslip and it still shows the same figures. */
    reviewed: boolean;
    netPayable: number;
    paidDays: number;
}

export interface MailPlan {
    month: number;
    year: number;
    scope: string[];
    confirmation: { required: boolean; confirmed: boolean; confirmedBy: string | null; confirmedAt: string | null; confirmerEmpno: string };
    items: MailPlanItem[];
    individual: MailPlanItem[];
    departments: { department: string; email: string; items: MailPlanItem[] }[];
    blocked: MailPlanItem[];
    /** How many of the payslips that can be sent have been checked. Sending needs all of them. */
    review: { done: number; total: number };
}

const parseScope = (s: unknown): string[] => String(s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
export const scopeKey = (scope: string[]) => (scope.length ? [...scope].sort().join(", ") : "ALL");

export async function getPayrollScope(): Promise<string[]> {
    return parseScope(await PolicyConfigService.get<string>("payroll.scope_departments"));
}

export async function getConfirmation(month: number, year: number) {
    const [required, confirmerEmpno, scope] = await Promise.all([
        PolicyConfigService.get<boolean>("payroll.require_confirmation"),
        PolicyConfigService.get<string>("payroll.confirmer_empno"),
        getPayrollScope(),
    ]);
    const row = await prisma.payrollConfirmation.findUnique({
        where: { organizationId_payMonth_payYear_scope: { organizationId: DEFAULT_ORG_ID, payMonth: month, payYear: year, scope: scopeKey(scope) } },
    });
    return {
        required: required !== false,
        confirmed: !!row,
        confirmedBy: row?.confirmedBy ?? null,
        confirmedAt: row?.confirmedAt?.toISOString() ?? null,
        confirmerEmpno: String(confirmerEmpno ?? ""),
    };
}

/**
 * Confirming payroll builds every payslip of the month from attendance and the current rules (nothing is emailed),
 * clears any earlier review, and records the confirmation. Finance then checks the payslips one by one.
 */
export async function confirmPayroll(month: number, year: number, byEmpno: string) {
    const scope = await getPayrollScope();
    const period = await loadPayPeriod(month, year);
    const staff = period ? Object.keys(period.structureByEmpNo) : [];
    const eligible = staff.length
        ? (await prisma.employee.findMany({ where: { EMPNO: { in: staff }, deletedAt: null, contractorId: null, NOT: { employmentType: "CONTRACTOR_LABOR" } }, select: { EMPNO: true, department: true } }))
            .filter((e) => scope.length === 0 || scope.some((s) => s.toLowerCase() === String(e.department ?? "").trim().toLowerCase()))
            .map((e) => e.EMPNO)
        : [];
    if (eligible.length) await regeneratePayslipsForMonth(month, year, eligible);
    const exists = await prisma.payslip.count({ where: { payMonth: month, payYear: year } });
    if (exists === 0) throw new Error("There are no payslips for that month to confirm.");
    await prisma.$executeRaw`delete from hr_payslip_reviews where pay_month = ${month} and pay_year = ${year}`;
    return prisma.payrollConfirmation.upsert({
        where: { organizationId_payMonth_payYear_scope: { organizationId: DEFAULT_ORG_ID, payMonth: month, payYear: year, scope: scopeKey(scope) } },
        create: { payMonth: month, payYear: year, scope: scopeKey(scope), confirmedBy: byEmpno, organizationId: DEFAULT_ORG_ID },
        update: { confirmedBy: byEmpno, confirmedAt: new Date() },
    });
}

export async function clearReviews(month: number, year: number) {
    await prisma.$executeRaw`delete from hr_payslip_reviews where pay_month = ${month} and pay_year = ${year}`;
}

/** Finance has looked at one payslip. Only a payslip that is in this month's send list can be marked. */
export async function markReviewed(month: number, year: number, empNo: string, by: string): Promise<void> {
    const c = await getConfirmation(month, year);
    if (c.required && !c.confirmed) throw new Error("Confirm payroll first.");
    const slip = await prisma.payslip.findUnique({ where: { empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year } }, select: { netPayable: true, paidDays: true } });
    if (!slip) throw new Error("That payslip does not exist.");
    await prisma.$executeRaw`insert into hr_payslip_reviews (pay_month, pay_year, emp_no, net_payable, paid_days, reviewed_by) values (${month}, ${year}, ${empNo}, ${slip.netPayable}, ${slip.paidDays}, ${by})
        on conflict (pay_month, pay_year, emp_no) do update set net_payable = excluded.net_payable, paid_days = excluded.paid_days, reviewed_by = excluded.reviewed_by, reviewed_at = now()`;
}

/** Works out who would get what, without sending anything. */
export async function planPayslipMail(month: number, year: number, explicitEmpNos: string[] = []): Promise<MailPlan> {
    const explicit = new Set(explicitEmpNos);
    const scope = await getPayrollScope();
    const inScope = (d: string | null | undefined) => scope.length === 0 || scope.some((s) => s.toLowerCase() === String(d ?? "").trim().toLowerCase());

    const slips = await prisma.payslip.findMany({ where: { payMonth: month, payYear: year }, select: { empNo: true, paidDays: true, netPayable: true } });
    const reviews = await prisma.$queryRaw<{ emp_no: string; net_payable: number; paid_days: number }[]>`select emp_no, net_payable, paid_days from hr_payslip_reviews where pay_month = ${month} and pay_year = ${year}`;
    const reviewBy = new Map(reviews.map((r) => [r.emp_no, r]));
    const isReviewed = (s: { empNo: string; paidDays: number; netPayable: number }) => { const r = reviewBy.get(s.empNo); return !!r && Math.abs(r.net_payable - s.netPayable) < 0.005 && Math.abs(r.paid_days - s.paidDays) < 0.005; };
    const emps = await prisma.employee.findMany({
        where: { EMPNO: { in: slips.map((s) => s.empNo) } },
        select: { EMPNO: true, name: true, department: true, presentEmail: true, contractorId: true, employmentType: true },
    });
    const empBy = new Map(emps.map((e) => [e.EMPNO, e]));
    const deptEmails = await prisma.departmentEmail.findMany({ where: { organizationId: DEFAULT_ORG_ID } });
    const deptEmail = new Map(deptEmails.map((d) => [d.department.toLowerCase(), d.email]));
    const sent = await prisma.payslipMailLog.findMany({ where: { payMonth: month, payYear: year, status: "SENT" }, select: { empNos: true } });
    const sentSet = new Set(sent.flatMap((s) => s.empNos));

    const items: MailPlanItem[] = [];
    for (const s of slips) {
        const e = empBy.get(s.empNo);
        if (!e || !(inScope(e.department) || explicit.has(e.EMPNO))) continue; // a person picked by name is always included
        if (!(s.paidDays > 0)) continue; // a payslip for nobody who worked is not mailed
        if (e.contractorId || (e.employmentType as string) === "CONTRACTOR_LABOR") continue; // contract workers get no payslip
        const department = String(e.department ?? "").trim();
        const contractWorker = !!e.contractorId || e.employmentType === "CONTRACTOR_LABOR";
        // An address on the internal login domain (erp.local) is a sign-in name, not a mailbox.
        const personal = !contractWorker && isValidEmail(e.presentEmail) && !/@erp\.local$/i.test(String(e.presentEmail).trim())
            ? String(e.presentEmail).trim().toLowerCase()
            : null;
        const dEmail = deptEmail.get(department.toLowerCase()) ?? null;
        let item: MailPlanItem;
        if (personal) {
            item = { empNo: e.EMPNO, name: e.name.trim(), department, contractWorker, route: "INDIVIDUAL", recipient: personal, reason: "Has a personal email", alreadySent: sentSet.has(e.EMPNO), reviewed: isReviewed(s), netPayable: s.netPayable, paidDays: s.paidDays };
        } else if (dEmail && isValidEmail(dEmail)) {
            item = {
                empNo: e.EMPNO, name: e.name.trim(), department, contractWorker, route: "DEPARTMENT", recipient: dEmail.toLowerCase(),
                reason: contractWorker ? "Contract worker: department mailbox only" : "No personal email: department mailbox", alreadySent: sentSet.has(e.EMPNO), reviewed: isReviewed(s), netPayable: s.netPayable, paidDays: s.paidDays,
            };
        } else {
            item = {
                empNo: e.EMPNO, name: e.name.trim(), department, contractWorker, route: "BLOCKED", recipient: null,
                reason: department ? `No email for ${department}: add the department email in Policy Configuration` : "No department on the record", alreadySent: false, reviewed: isReviewed(s), netPayable: s.netPayable, paidDays: s.paidDays,
            };
        }
        items.push(item);
    }
    items.sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));

    const byDept = new Map<string, { department: string; email: string; items: MailPlanItem[] }>();
    for (const i of items.filter((x) => x.route === "DEPARTMENT")) {
        const g = byDept.get(i.recipient!) ?? { department: i.department, email: i.recipient!, items: [] };
        if (!g.department.split(" / ").includes(i.department)) g.department = `${g.department} / ${i.department}`;
        g.items.push(i);
        byDept.set(i.recipient!, g);
    }
    return {
        month, year, scope,
        confirmation: await getConfirmation(month, year),
        items,
        individual: items.filter((x) => x.route === "INDIVIDUAL"),
        departments: [...byDept.values()],
        blocked: items.filter((x) => x.route === "BLOCKED"),
        review: { done: items.filter((x) => x.route !== "BLOCKED" && x.reviewed).length, total: items.filter((x) => x.route !== "BLOCKED").length },
    };
}

const maskTail = (s: string | null | undefined, keep = 4) => {
    const t = String(s ?? "").replace(/\s+/g, "");
    return t.length <= keep ? t : "X".repeat(t.length - keep) + t.slice(-keep);
};

/** Everything the PDF needs for one stored payslip. `own`: the person themselves is looking, so nothing is hidden. */
export async function buildPdfData(empNo: string, month: number, year: number, own = false): Promise<PayslipPdfData | null> {
    const p = await prisma.payslip.findUnique({ where: { empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year } } });
    if (!p) return null;
    const e = await prisma.employee.findUnique({
        where: { EMPNO: empNo },
        select: { name: true, designation: true, department: true, dateOfJoining: true, bankName: true, bankAccountNumber: true, panNo: true, uanNumber: true },
    });
    const f = (n: number | null) => (n == null ? 0 : n);
    return {
        employeeName: e?.name?.trim() || p.employeeName,
        empNo,
        designation: e?.designation ?? p.designation,
        department: e?.department ?? p.department,
        dateOfJoining: e?.dateOfJoining ? e.dateOfJoining.toLocaleDateString("en-GB") : null,
        bankName: e?.bankName ?? null,
        bankAccount: e?.bankAccountNumber ? (own ? e.bankAccountNumber : maskTail(e.bankAccountNumber)) : null,
        pan: e?.panNo ? (own ? e.panNo : maskTail(e.panNo)) : null,
        uan: e?.uanNumber ?? null,
        payMonth: p.payMonth, payYear: p.payYear, totalDays: p.totalDays, paidDays: p.paidDays, lopDays: p.lopDays,
        workedDays: p.workedDays, holidayDays: p.holidayDays, weeklyOffDays: p.weeklyOffDays,
        arrearDays: p.arrearDays, arrearAdjusted: p.arrearAdjusted, arrearBalance: p.arrearBalance, leaveAdjusted: p.leaveAdjusted,
        clEarned: p.clEarned, clTaken: p.clTaken, clBalance: p.clBalance,
        basicSalary: p.basicSalary, hra: p.hra, conveyance: p.conveyance, medicalAllowance: p.medicalAllowance, flexiAllowance: p.flexiAllowance,
        overtime: f(p.overtime), otHours: f(p.otHours), grossEarnings: p.grossEarnings,
        epf: p.epf, esi: p.esi, pt: p.pt, tds: p.tds, advance: f(p.advance), emi: f((p as any).emi), totalDeductions: p.totalDeductions, netPayable: p.netPayable,
        ...fullEarningsForPdf(p),
    };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);

const shell = (inner: string) => `
  </div>
  ${inner}
  <p style="margin-top:28px;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:12px">
    This email carries confidential salary information meant only for the people named in it. If it reached you by mistake,
    please delete it and let finance@enggclusterpune.com know.
  </p>
</div>`;

export function individualMail(name: string, month: number, year: number) {
    const m = `${MONTHS[month - 1]} ${year}`;
    const first = name.trim().split(/\s+/)[0] || "";
    return {
        subject: `Salary Payslips for ${m}`,
        html: shell(`
  <p>Dear ${esc(first)},</p>
  <p>Your payslip for <strong>${m}</strong> is attached to this email as a PDF. We have also attached an Excel sheet with your attendance for the month (late days are marked in dark yellow) and a short, plain explanation of how your salary was worked out.</p>
  <p>Please check the days and amounts. If anything looks not quite right, reply to this email or speak to HR before the end of the week and it will be looked into.</p>
  <p>Thank you for your work this month.</p>
  <p>Regards,<br>Finance and HR<br>${esc(companyName)}</p>`),
        text: `Dear ${first},\n\nYour payslip for ${m} is attached as a PDF, with an Excel sheet of your attendance and how your salary was worked out. If anything looks wrong, reply to this email or speak to HR.\n\nRegards,\nFinance and HR\n${companyName}`,
    };
}

export function departmentMail(department: string, month: number, year: number, names: { empNo: string; name: string }[], part?: string) {
    const m = `${MONTHS[month - 1]} ${year}`;
    const rows = names.map((n) => `<li>${esc(n.name)} <span style="color:#6b7280">(${esc(n.empNo)})</span></li>`).join("");
    return {
        subject: `Salary Payslips for ${m}${part ? ` ${part}` : ""}`,
        html: shell(`
  <p>Hello ${esc(department)} team,</p>
  <p>The payslips for <strong>${m}</strong> of the people below are attached to this email, one PDF each, together with one Excel file that has a sheet for every person: their attendance day by day, and how their salary was worked out. These colleagues have no email address of their own, so please print the payslips and hand each one to the person named on it.</p>
  <ul style="padding-left:18px">${rows}</ul>
  <p>If a payslip looks not quite right, reply to this email or tell HR and it will be corrected.</p>
  <p>Regards,<br>Finance and HR<br>${esc(companyName)}</p>`),
        text: `Hello ${department} team,\n\nThe payslips for ${m} of the following people are attached (one PDF each, plus one Excel file with a sheet for every person showing attendance and how the salary was worked out). They have no email of their own, so please print and hand each one over:\n${names.map((n) => `- ${n.name} (${n.empNo})`).join("\n")}\n\nRegards,\nFinance and HR\n${companyName}`,
    };
}

export interface SendReport {
    sent: number;
    failed: number;
    skipped: number;
    mails: { kind: string; recipient: string; subject: string; count: number; ok: boolean; error?: string }[];
    message?: string;
}

/**
 * Sends the planned payslip emails. Refuses to run if payroll needs confirmation and has not been confirmed.
 * `onlyEmpNos` limits the send (for example one person as a test); `resend` sends again to people already mailed.
 */
export async function sendPayslipMail(
    month: number,
    year: number,
    opts: { onlyEmpNos?: string[]; resend?: boolean; sentBy?: string } = {},
): Promise<SendReport> {
    const plan = await planPayslipMail(month, year, opts.onlyEmpNos ?? []);
    if (plan.confirmation.required && !plan.confirmation.confirmed) {
        return { sent: 0, failed: 0, skipped: 0, mails: [], message: "Payroll for this month has not been confirmed yet. The confirmer needs to confirm it before payslips are emailed." };
    }
    if (plan.review.done < plan.review.total) {
        return { sent: 0, failed: 0, skipped: 0, mails: [], message: `Finance has checked ${plan.review.done} of ${plan.review.total} payslips. Check every payslip before sending.` };
    }
    const only = opts.onlyEmpNos && opts.onlyEmpNos.length > 0 ? new Set(opts.onlyEmpNos) : null;
    const wanted = (i: MailPlanItem) => (!only || only.has(i.empNo)) && (opts.resend || !i.alreadySent);
    const report: SendReport = { sent: 0, failed: 0, skipped: 0, mails: [] };
    report.skipped = plan.items.filter((i) => !wanted(i) || i.route === "BLOCKED").length;

    const log = (kind: string, recipient: string, department: string | null, empNos: string[], subject: string, r: { ok: boolean; id?: string; error?: string }) =>
        prisma.payslipMailLog.create({
            data: { payMonth: month, payYear: year, kind, recipient, department, empNos, subject, status: r.ok ? "SENT" : "FAILED", error: r.error ?? null, providerId: r.id ?? null, sentBy: opts.sentBy ?? null, organizationId: DEFAULT_ORG_ID },
        });

    const payFor = async (empNo: string): Promise<PayFigures | null> => {
        const d = await buildPdfData(empNo, month, year);
        if (!d) return null;
        const n = (v: number | null | undefined) => (Number.isFinite(Number(v)) ? Number(v) : 0);
        return {
            paidDays: n(d.paidDays), totalDays: n(d.totalDays), lopDays: n(d.lopDays), arrearDays: n(d.arrearDays), arrearAdjusted: n(d.arrearAdjusted), arrearBalance: n(d.arrearBalance),
            grossEarnings: n(d.grossEarnings), basicSalary: n(d.basicSalary), epf: n(d.epf), esi: n(d.esi), pt: n(d.pt), tds: n(d.tds), advance: n(d.advance), overtime: n(d.overtime), otHours: n(d.otHours),
            totalDeductions: n(d.totalDeductions), netPayable: n(d.netPayable), holidayDays: n(d.holidayDays), weeklyOffDays: n(d.weeklyOffDays), workedDays: n(d.workedDays),
        };
    };
    const sheetFile = (label: string, suffix = "") => `Attendance_${fileSafe(label)}_${MONTHS[month - 1].slice(0, 3)}${year}${suffix}.xlsx`;
    const pdfFor = async (i: MailPlanItem) => {
        const data = await buildPdfData(i.empNo, month, year);
        if (!data) return null;
        return { filename: `Payslip_${i.empNo}_${fileSafe(i.name)}_${MONTHS[month - 1].slice(0, 3)}${year}.pdf`, content: await renderPayslipPdf(data) };
    };

    for (const i of plan.individual.filter(wanted)) {
        const att = await pdfFor(i);
        if (!att) { report.failed++; report.mails.push({ kind: "INDIVIDUAL", recipient: i.recipient!, subject: "", count: 1, ok: false, error: "Payslip not found" }); continue; }
        const mail = individualMail(i.name, month, year);
        const r = await sendEmailDetailed({ to: i.recipient!, subject: mail.subject, html: mail.html, text: mail.text, purpose: "payslip", attachments: [att, { filename: sheetFile(i.name), content: await buildAttendanceWorkbook([i.empNo], month, year, payFor) }] });
        await log("INDIVIDUAL", i.recipient!, i.department, [i.empNo], mail.subject, r);
        r.ok ? report.sent++ : report.failed++;
        report.mails.push({ kind: "INDIVIDUAL", recipient: i.recipient!, subject: mail.subject, count: 1, ok: r.ok, error: r.error });
    }

    for (const g of plan.departments) {
        const todo = g.items.filter(wanted);
        for (let start = 0; start < todo.length; start += MAX_PDFS_PER_MAIL) {
            const chunk = todo.slice(start, start + MAX_PDFS_PER_MAIL);
            const parts = Math.ceil(todo.length / MAX_PDFS_PER_MAIL);
            const part = parts > 1 ? `(part ${start / MAX_PDFS_PER_MAIL + 1} of ${parts})` : undefined;
            const atts: { filename: string; content: Buffer }[] = [];
            const present: MailPlanItem[] = [];
            for (const i of chunk) {
                const a = await pdfFor(i);
                if (a) { atts.push(a); present.push(i); }
            }
            if (present.length === 0) continue;
            const mail = departmentMail(g.department, month, year, present.map((p) => ({ empNo: p.empNo, name: p.name })), part);
            const r = await sendEmailDetailed({ to: g.email, subject: mail.subject, html: mail.html, text: mail.text, purpose: "payslip", attachments: [...atts, { filename: sheetFile(g.department, part ? `_part${start / MAX_PDFS_PER_MAIL + 1}` : ""), content: await buildAttendanceWorkbook(present.map((p) => p.empNo), month, year, payFor, g.department) }] });
            await log("DEPARTMENT", g.email, g.department, present.map((p) => p.empNo), mail.subject, r);
            r.ok ? (report.sent += present.length) : (report.failed += present.length);
            report.mails.push({ kind: "DEPARTMENT", recipient: g.email, subject: mail.subject, count: present.length, ok: r.ok, error: r.error });
        }
    }
    return report;
}

/**
 * Full earnings and loss of pay for the PDF. Newer payslips carry them; for an older one with lost days they are worked
 * back from the days paid (rounded to the rupee), so loss of pay still shows as a deduction.
 */
export function fullEarningsForPdf(p: {
    totalDays: number; paidDays: number; lopDays: number; basicSalary: number; hra: number; conveyance: number; medicalAllowance: number; flexiAllowance: number;
    fullBasic: number | null; fullHra: number | null; fullConveyance: number | null; fullMedical: number | null; fullFlexi: number | null; lopAmount: number | null;
}) {
    if (p.fullBasic != null && p.lopAmount != null) {
        return { fullBasic: p.fullBasic, fullHra: p.fullHra, fullConveyance: p.fullConveyance, fullMedical: p.fullMedical, fullFlexi: p.fullFlexi, lopAmount: p.lopAmount };
    }
    if (!(p.lopDays > 0) || !(p.paidDays > 0) || !(p.totalDays > 0)) return {};
    const ratio = p.paidDays / p.totalDays;
    const up = (n: number) => Math.round(n / ratio);
    const full = { fullBasic: up(p.basicSalary), fullHra: up(p.hra), fullConveyance: up(p.conveyance), fullMedical: up(p.medicalAllowance), fullFlexi: up(p.flexiAllowance) };
    const fullSum = full.fullBasic + full.fullHra + full.fullConveyance + full.fullMedical + full.fullFlexi;
    return { ...full, lopAmount: Math.max(0, fullSum - (p.basicSalary + p.hra + p.conveyance + p.medicalAllowance + p.flexiAllowance)) };
}
