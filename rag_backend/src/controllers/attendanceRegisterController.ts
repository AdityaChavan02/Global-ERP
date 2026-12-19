import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { resolveVisibleEmpnos } from "../middleware/accessScope";
import { buildMonthlyRegister } from "../services/attendanceRegister.service";
import { renderRegisterWorkbook } from "../services/attendanceRegisterExcel";
import { withArrears } from "../services/arrears.service";
import { renderAttendanceWorkbook } from "../services/attendanceWorkbook.service";

// Monthly attendance register: the HR sheet (P / A / HA / WO / PH / LV + totals).

const parseMonthParam = (raw: unknown): { year: number; month: number } | null => {
    const m = typeof raw === "string" ? /^(\d{4})-(\d{2})$/.exec(raw) : null;
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
    return { year, month };
};

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const sendWorkbook = (res: Response, buffer: Buffer, filename: string) => {
    res.setHeader("Content-Type", XLSX_MIME);
    res.setHeader("Content-Disposition", `attachment; filename="${filename.replace(/[^\w.-]+/g, "_")}"`);
    res.setHeader("Content-Length", String(buffer.length));
    return res.status(200).send(buffer);
};

const csvList = (v: unknown): string[] | undefined =>
    typeof v === "string" && v.trim() ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

// Everyone the requester may see: HR / Senior all, a manager their own department, a junior only themself.
async function loadScopedRegister(req: HrmsRequest, month: { year: number; month: number }) {
    const visible = await resolveVisibleEmpnos(req);
    return buildMonthlyRegister({
        ...month,
        empnos: visible ?? undefined,
        companies: csvList(req.query.companies),
        department: typeof req.query.department === "string" && req.query.department ? req.query.department : undefined,
    });
}

export const getMonthlyRegisterController = async (req: HrmsRequest, res: Response) => {
    try {
        const month = parseMonthParam(req.query.month);
        if (!month) return res.status(400).json({ success: false, message: "month must look like 2026-08." });
        return res.status(200).json({ success: true, data: await loadScopedRegister(req, month) });
    } catch (error) {
        console.error("Monthly register error:", error);
        return res.status(500).json({ success: false, message: "We couldn't build the attendance register just now. Please try again." });
    }
};

// Master export: the whole month for everyone in scope, in the HR sheet layout.
export const exportMonthlyRegisterController = async (req: HrmsRequest, res: Response) => {
    try {
        const month = parseMonthParam(req.query.month);
        if (!month) return res.status(400).json({ success: false, message: "month must look like 2026-08." });
        const register = await loadScopedRegister(req, month);
        if (register.rows.length === 0) {
            return res.status(404).json({ success: false, message: "No employees to export for this month." });
        }
        const buffer = await renderRegisterWorkbook(await withArrears(register), { perCompany: true });
        return sendWorkbook(res, buffer, `Attendance_${register.label.replace(" ", "_")}.xlsx`);
    } catch (error) {
        console.error("Monthly register export error:", error);
        return res.status(500).json({ success: false, message: "We couldn't export the attendance register just now. Please try again." });
    }
};

export const getEmployeeRegisterController = async (req: HrmsRequest, res: Response) => {
    try {
        const month = parseMonthParam(req.query.month);
        if (!month) return res.status(400).json({ success: false, message: "month must look like 2026-08." });
        const register = await buildMonthlyRegister({ ...month, empnos: [req.params.empNo as string] });
        return res.status(200).json({ success: true, data: register });
    } catch (error) {
        console.error("Employee register error:", error);
        return res.status(500).json({ success: false, message: "We couldn't build the attendance register just now. Please try again." });
    }
};

// Individual export: same layout, one row.
export const exportEmployeeRegisterController = async (req: HrmsRequest, res: Response) => {
    try {
        const month = parseMonthParam(req.query.month);
        if (!month) return res.status(400).json({ success: false, message: "month must look like 2026-08." });
        const empNo = req.params.empNo as string;
        const register = await buildMonthlyRegister({ ...month, empnos: [empNo] });
        if (register.rows.length === 0) {
            return res.status(404).json({ success: false, message: "Employee not found for this month." });
        }
        const buffer = await renderRegisterWorkbook(await withArrears(register));
        return sendWorkbook(res, buffer, `${empNo}_Attendance_${register.label.replace(" ", "_")}.xlsx`);
    } catch (error) {
        console.error("Employee register export error:", error);
        return res.status(500).json({ success: false, message: "We couldn't export the attendance register just now. Please try again." });
    }
};

// One workbook per download: company register, punch records and overtime, plus each contractor firm's
// punch record and an overtime sheet. HR and Senior only.
export const exportAttendanceWorkbookController = async (req: HrmsRequest, res: Response) => {
    const month = parseMonthParam(req.query.month);
    if (!month) return res.status(400).json({ success: false, message: "month must be YYYY-MM" });
    const allowed = ["sukhakarta", "swami", "shivanya"] as const;
    const requested = (csvList(req.query.companies) ?? []).map((c) => c.toLowerCase());
    const companies = allowed.filter((c) => requested.includes(c));
    if (companies.length === 0) return res.status(400).json({ success: false, message: "Choose at least one company" });
    const buffer = await renderAttendanceWorkbook({ ...month, companies: [...companies] });
    const label = companies.length === 3 ? "All-companies" : companies.join("-");
    return sendWorkbook(res, buffer, `Attendance-${label}-${month.year}-${String(month.month).padStart(2, "0")}.xlsx`);
};
