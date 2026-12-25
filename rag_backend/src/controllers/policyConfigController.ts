import { payrollLevelFor, effectiveAreas } from "../utils/areaAccess";
import { Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import { PolicyConfigService } from "../services/policyConfig.service";
import { isRulesOwner } from "../services/rulesOwner";
import { classifyPolicyChange, parseEffectiveFrom, type Effective } from "../services/policyChangeEffects.service";

// Each group of settings belongs to a module. A person sees, and may change, only the groups of modules they hold
// (changing needs edit on that module); whoever holds Access & Roles with edit sees all, as they set up who sees what.
const AREA_OF_PREFIX: Record<string, string> = {
    attendance: "attendance", biometric: "attendance",
    leave: "leave", holiday: "leave",
    payroll: "payroll", ctc: "payroll", statutory: "payroll", bonus: "payroll",
    notice_period: "separation", grievance: "grievance",
};
const areaOfKey = (k: string) => AREA_OF_PREFIX[k.split(".")[0]] ?? "company_settings"; // mail, notification, access, hr...

/**
 * A setting that changes pay or attendance must say from which date it applies: the payslips from that month to this one
 * are worked out again. Returns the date, or the problem to show (nothing is saved then). Other settings need no date.
 */
async function readEffective(req: AuthRequest, keys: string[]): Promise<{ applies?: { effective: Effective; includeConfirmed: boolean }; problem?: { code: string; message: string } }> {
    if (!classifyPolicyChange(keys).pay) return {};
    const given = req.body?.effectiveFrom;
    if (given === undefined || given === null || given === "") return { problem: { code: "EFFECTIVE_FROM_REQUIRED", message: "Choose the date from which this change applies. Payslips from that month are worked out again." } };
    const effective = parseEffectiveFrom(given);
    if (typeof effective === "string") return { problem: { code: "EFFECTIVE_FROM_INVALID", message: effective } };
    // Reopening a month finance has confirmed is finance's call.
    const includeConfirmed = req.body?.includeConfirmed === true && (await payrollLevelFor(req as any)) === "edit";
    return { applies: { effective, includeConfirmed } };
}

export const listPolicyConfig = async (req: AuthRequest, res: Response) => {
    const rows = await PolicyConfigService.listAll();
    const mine = await effectiveAreas(req as any);
    const all = mine.access_roles === "edit";
    res.status(200).json({ success: true, data: all ? rows : rows.filter((r) => !!mine[areaOfKey(r.key)]) });
};

async function mayChangeKeys(req: AuthRequest, keys: string[]): Promise<boolean> {
    // Who the super admin is can be changed only by the super admin.
    if (keys.includes("access.configurer_empno") && !(await isRulesOwner((req.user as any)?.employee_id ?? (req.user as any)?.empno))) return false;
    const mine = await effectiveAreas(req as any);
    return mine.access_roles === "edit" || keys.every((k) => mine[areaOfKey(k)] === "edit");
}
const AREA_DENIED = "You can change only the settings of the modules you hold with edit access. Nothing yet was saved.";

// Pay and statutory rates (PF, ESI, PT, CTC split, overtime, payroll switches) are finance's to change.
const isMoneyKey = (k: string) => /^(payroll|ctc|statutory)\./.test(k);
async function mayChangeMoneyKeys(req: AuthRequest, keys: string[]): Promise<boolean> {
    if (!keys.some(isMoneyKey)) return true;
    return (await payrollLevelFor(req as any)) === "edit";
}
const MONEY_DENIED = "Pay and statutory settings can be changed by the finance department only. Nothing yet was saved.";

export const updatePolicyConfig = async (req: AuthRequest, res: Response) => {
    const { key } = req.params;
    const { value } = req.body as { value: unknown };
    if (!(await mayChangeKeys(req, [String(key)]))) return res.status(403).json({ success: false, message: AREA_DENIED });
    if (!(await mayChangeMoneyKeys(req, [String(key)]))) return res.status(403).json({ success: false, message: MONEY_DENIED });
    if (value === undefined) {
        return res.status(400).json({ success: false, message: "value is required." });
    }
    const when = await readEffective(req, [String(key)]);
    if (when.problem) return res.status(400).json({ success: false, ...when.problem });
    try {
        const out = await PolicyConfigService.setMany([{ key: key as string, value }], {
            userId: req.user?.id,
            actorLabel: req.user?.email,
        }, undefined, when.applies);
        if (Object.keys(out.errors).length > 0) return res.status(400).json({ success: false, message: Object.values(out.errors)[0], errors: out.errors });
        res.status(200).json({ success: true, effects: out.effects });
    } catch (error: any) {
        res.status(400).json({ success: false, message: error?.message ?? "We couldn't update policy config just now. Please try again." });
    }
};

// PUT /policy-config { changes: [{ key, value, label }] }: the one Save at the top of the screen.
export const updatePolicyConfigBatch = async (req: AuthRequest, res: Response) => {
    const changes = (req.body?.changes ?? []) as { key: string; value: unknown; label?: string }[];
    if (!Array.isArray(changes) || changes.length === 0) {
        return res.status(400).json({ success: false, message: "There is nothing to save." });
    }
    if (changes.length > 300) return res.status(400).json({ success: false, message: "Too many changes at once." });
    if (!(await mayChangeKeys(req, changes.map((c) => String(c.key))))) return res.status(403).json({ success: false, message: AREA_DENIED });
    if (!(await mayChangeMoneyKeys(req, changes.map((c) => String(c.key))))) return res.status(403).json({ success: false, message: MONEY_DENIED });
    const when = await readEffective(req, changes.map((c) => String(c.key)));
    if (when.problem) return res.status(400).json({ success: false, ...when.problem });
    try {
        const out = await PolicyConfigService.setMany(
            changes.map((c) => ({ key: String(c.key), value: c.value, label: c.label ? String(c.label).slice(0, 160) : undefined })),
            { userId: req.user?.id, actorLabel: req.user?.email },
            undefined,
            when.applies,
        );
        if (Object.keys(out.errors).length > 0) {
            return res.status(400).json({ success: false, message: "Some values are not valid. Nothing yet was saved.", errors: out.errors });
        }
        return res.status(200).json({ success: true, saved: out.saved, effects: out.effects });
    } catch (error: any) {
        console.error("policy batch save failed:", error);
        return res.status(500).json({ success: false, message: "We couldn't save the settings. Nothing was changed just now. Please try again." });
    }
};

export const getMailStatusController = async (_req: AuthRequest, res: Response) => {
    const { getMailStatus } = await import("../services/mailService");
    res.status(200).json({ success: true, ...getMailStatus() });
};
