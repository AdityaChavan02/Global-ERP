import { describe, it, expect } from "vitest";
import { renderPayslipPdf, PayslipPdfData } from "../../src/services/payslipPdf.service";
import { getSenderFor, isValidEmail, getMailStatus } from "../../src/services/mailService";
import { individualMail, departmentMail } from "../../src/services/payslipMail.service";
import { rateLimit } from "../../src/middleware/security";

const base: PayslipPdfData = {
    employeeName: "Pravin Guthe", empNo: "EMP001", designation: "Manager", department: "Laser Shop", dateOfJoining: "08/09/2023",
    bankName: "Test Bank", bankAccount: "XXXXXX1234", pan: "XXXXXX123F", uan: "1000000001", payMonth: 10, payYear: 2026,
    totalDays: 31, paidDays: 31, lopDays: 0, workedDays: 26, holidayDays: 1, weeklyOffDays: 3, arrearDays: 2, arrearAdjusted: 1, arrearBalance: 6,
    leaveAdjusted: 0, clEarned: 30, clTaken: 0, clBalance: 28,
    basicSalary: 50000, hra: 20000, conveyance: 1600, medicalAllowance: 1250, flexiAllowance: 27150, overtime: 0, otHours: 0, grossEarnings: 100000,
    epf: 1800, esi: 0, pt: 200, tds: 0, advance: 0, totalDeductions: 2000, netPayable: 98000,
};

describe("payslip PDF", () => {
    it("draws a one page A4 PDF", async () => {
        const pdf = await renderPayslipPdf(base);
        expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
        expect(pdf.length).toBeGreaterThan(3000);
        const { PDFDocument } = await import("pdf-lib");
        expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
    });

    it("survives odd names, a long name, an advance, overtime and zero pay", async () => {
        const odd = await renderPayslipPdf({ ...base, employeeName: "Zoë हिन्दी " + "Very".repeat(40), advance: 5000, overtime: 1250, otHours: 10, totalDeductions: 7000, netPayable: 94250 });
        expect(odd.length).toBeGreaterThan(3000);
        const zero = await renderPayslipPdf({ ...base, paidDays: 0, lopDays: 31, basicSalary: 0, hra: 0, conveyance: 0, medicalAllowance: 0, flexiAllowance: 0, grossEarnings: 0, pt: 0, epf: 0, totalDeductions: 0, netPayable: 0 });
        expect(zero.length).toBeGreaterThan(3000);
        const blanks = await renderPayslipPdf({ ...base, designation: null, department: null, dateOfJoining: null, bankName: null, bankAccount: null, pan: null, uan: null, workedDays: NaN as any });
        expect(blanks.length).toBeGreaterThan(3000);
    });
});

describe("mail senders and addresses", () => {
    it("payslips go from finance and everything else from training, on the company domain only", () => {
        delete process.env.MAIL_FROM_PAYSLIP; delete process.env.MAIL_FROM_RECRUITMENT; delete process.env.MAIL_FROM;
        expect(getSenderFor("payslip")).toBe("finance@enggclusterpune.com");
        expect(getSenderFor("recruitment")).toBe("training@enggclusterpune.com");
        expect(getSenderFor("general", "HR")).toBe("training@enggclusterpune.com");
        process.env.MAIL_FROM_PAYSLIP = "someone@gmail.com";
        expect(getSenderFor("payslip")).toBe("finance@enggclusterpune.com"); // a foreign sender is never used
        delete process.env.MAIL_FROM_PAYSLIP;
    });

    it("rejects bad addresses and header tricks", () => {
        expect(isValidEmail("pravinguthe@gmail.com")).toBe(true);
        expect(isValidEmail("a b@c.com")).toBe(false);
        expect(isValidEmail("x@y")).toBe(false);
        expect(isValidEmail("a@b.com,c@d.com")).toBe(false);
        expect(isValidEmail("")).toBe(false);
        expect(isValidEmail(null)).toBe(false);
    });

    it("says email is not set up until the key is present", () => {
        const old = process.env.RESEND_API_KEY;
        delete process.env.RESEND_API_KEY;
        expect(getMailStatus().configured).toBe(false);
        process.env.RESEND_API_KEY = "re_abcdefghijklmnop";
        expect(getMailStatus().configured).toBe(true);
        if (old) process.env.RESEND_API_KEY = old; else delete process.env.RESEND_API_KEY;
    });
});

describe("payslip email text", () => {
    it("an individual mail is addressed to the person and carries no amounts", () => {
        const m = individualMail("Pravin Guthe", 10, 2026);
        expect(m.subject).toBe("Your payslip for October 2026");
        expect(m.html).toContain("Dear Pravin");
        expect(m.html).not.toMatch(/\d{2},\d{3}/);
    });

    it("a department mail lists everyone and escapes names", () => {
        const m = departmentMail("Laser Shop", 10, 2026, [{ empNo: "SWM-001", name: "Anup <b>Singh</b>" }, { empNo: "EMP015", name: "Tipanna Nikumbhe" }]);
        expect(m.subject).toContain("Laser Shop (2 employees)");
        expect(m.html).toContain("Anup &lt;b&gt;Singh&lt;/b&gt;");
        expect(m.html).toContain("EMP015");
    });
});

describe("rate limiter", () => {
    it("lets the limit through then answers 429", () => {
        const limit = rateLimit({ windowMs: 60_000, max: 2, key: () => "k" });
        const calls: number[] = [];
        const res: any = { setHeader() {}, status(c: number) { calls.push(c); return this; }, json() { return this; } };
        let passed = 0;
        for (let i = 0; i < 4; i++) limit({} as any, res, () => { passed++; });
        expect(passed).toBe(2);
        expect(calls).toEqual([429, 429]);
    });
});
