import { Response, NextFunction } from "express";
import { HrmsRequest } from "./rbac";
import { payrollLevelFor, areaLevelFor } from "../utils/areaAccess";

/**
 * Salary figures belong to finance. On Employee Master responses the CTC fields are removed for everyone who does not
 * hold the payroll area, except a person looking at their own record. Writes of those fields by anyone without payroll
 * "edit" are dropped, so an HR edit of a name or a phone number can never touch salary.
 */
const MONEY_KEYS = new Set(["ctcPA", "ctcBreakdown"]);
// Bank details are seen by HR (onboarding), finance (payroll) and the director, and by the person themselves; nobody else.
const BANK_KEYS = new Set(["bankName", "bankAccountNumber", "bankIfscCode"]);

function stripKeys(value: unknown, keys: Set<string>): unknown {
    if (Array.isArray(value)) return value.map((v) => stripKeys(v, keys));
    if (value && typeof value === "object" && !(value instanceof Date)) {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (keys.has(k)) continue;
            out[k] = stripKeys(v, keys);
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
        const hideMoney = !level && !viewingSelf;
        const bankLevel = level || (await areaLevelFor(req, "onboarding"));
        const hideBank = !bankLevel && !viewingSelf;
        if (!bankLevel && req.body && typeof req.body === "object") {
            for (const k of BANK_KEYS) delete (req.body as Record<string, unknown>)[k];
        }
        if (hideMoney || hideBank) {
            const keys = new Set<string>([...(hideMoney ? MONEY_KEYS : []), ...(hideBank ? BANK_KEYS : [])]);
            const original = res.json.bind(res);
            // A handler that decided a department head may see their own person's bank details says so; salary is still removed.
            res.json = ((body: unknown) => original(stripKeys(body, res.locals.showBank ? new Set([...keys].filter((k) => !BANK_KEYS.has(k))) : keys))) as typeof res.json;
        }
        next();
    } catch (e) { next(e); }
};

/**
 * Two slices of an exit case belong to their own modules: the full and final settlement (money) to "exit_settlement" and
 * the no-dues clearance to "exit_nodues". People who do not hold a slice's module get the rest of the case without it,
 * and cannot overwrite it when they save. Someone who only views a slice can read it but not change it.
 */
const EXIT_SLICES: [string, string][] = [["settlement", "exit_settlement"], ["noDues", "exit_nodues"]];
export const hideSettlement = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        const hidden = new Set<string>();
        for (const [slice, module] of EXIT_SLICES) {
            const level = await areaLevelFor(req, module);
            if (level !== "edit" && req.body && typeof req.body === "object") delete (req.body as Record<string, unknown>)[slice];
            if (!level) hidden.add(slice);
        }
        if (hidden.size) {
            const original = res.json.bind(res);
            const cut = (v: unknown): unknown => {
                if (Array.isArray(v)) return v.map(cut);
                if (v && typeof v === "object" && !(v instanceof Date)) {
                    const o: Record<string, unknown> = {};
                    for (const [k, x] of Object.entries(v as Record<string, unknown>)) { if (hidden.has(k)) continue; o[k] = cut(x); }
                    return o;
                }
                return v;
            };
            res.json = ((body: unknown) => original(cut(body))) as typeof res.json;
        }
        next();
    } catch (e) { next(e); }
};
