import { Response, NextFunction } from "express";
import { HrmsRequest } from "./rbac";
import { payrollLevelFor } from "../utils/areaAccess";

/**
 * Salary figures belong to finance. On Employee Master responses the CTC fields are removed for everyone who does not
 * hold the payroll area, except a person looking at their own record. Writes of those fields by anyone without payroll
 * "edit" are dropped, so an HR edit of a name or a phone number can never touch salary.
 */
const MONEY_KEYS = new Set(["ctcPA", "ctcBreakdown"]);

function strip(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(strip);
    if (value && typeof value === "object" && !(value instanceof Date)) {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (MONEY_KEYS.has(k)) continue;
            out[k] = strip(v);
        }
        return out;
    }
    return value;
}

export const hideMoneyFromNonPayroll = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        const own = req.user?.employee_id ?? req.user?.empno ?? "";
        const viewingSelf = !!own && String(req.params?.empNo ?? "") === own;
        const level = await payrollLevelFor(req);
        const canEdit = level === "edit";
        if (!canEdit && req.body && typeof req.body === "object") {
            for (const k of MONEY_KEYS) delete (req.body as Record<string, unknown>)[k];
        }
        if (!level && !viewingSelf) {
            const original = res.json.bind(res);
            res.json = ((body: unknown) => original(strip(body))) as typeof res.json;
        }
        next();
    } catch (e) { next(e); }
};
