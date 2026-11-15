import { Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import { PolicyConfigService } from "../services/policyConfig.service";

export const listPolicyConfig = async (_req: AuthRequest, res: Response) => {
    const rows = await PolicyConfigService.listAll();
    res.status(200).json({ success: true, data: rows });
};

export const updatePolicyConfig = async (req: AuthRequest, res: Response) => {
    const { key } = req.params;
    const { value } = req.body as { value: unknown };
    if (value === undefined) {
        return res.status(400).json({ success: false, message: "value is required." });
    }
    try {
        const out = await PolicyConfigService.setMany([{ key: key as string, value }], {
            userId: req.user?.id,
            actorLabel: req.user?.email,
        });
        if (Object.keys(out.errors).length > 0) return res.status(400).json({ success: false, message: Object.values(out.errors)[0], errors: out.errors });
        res.status(200).json({ success: true });
    } catch (error: any) {
        res.status(400).json({ success: false, message: error?.message ?? "Failed to update policy config." });
    }
};

// PUT /policy-config { changes: [{ key, value, label }] }: the one Save at the top of the screen.
export const updatePolicyConfigBatch = async (req: AuthRequest, res: Response) => {
    const changes = (req.body?.changes ?? []) as { key: string; value: unknown; label?: string }[];
    if (!Array.isArray(changes) || changes.length === 0) {
        return res.status(400).json({ success: false, message: "There is nothing to save." });
    }
    if (changes.length > 300) return res.status(400).json({ success: false, message: "Too many changes at once." });
    try {
        const out = await PolicyConfigService.setMany(
            changes.map((c) => ({ key: String(c.key), value: c.value, label: c.label ? String(c.label).slice(0, 160) : undefined })),
            { userId: req.user?.id, actorLabel: req.user?.email },
        );
        if (Object.keys(out.errors).length > 0) {
            return res.status(400).json({ success: false, message: "Some values are not valid. Nothing was saved.", errors: out.errors });
        }
        return res.status(200).json({ success: true, saved: out.saved });
    } catch (error: any) {
        console.error("policy batch save failed:", error);
        return res.status(500).json({ success: false, message: "Could not save the settings. Nothing was changed." });
    }
};

export const getMailStatusController = async (_req: AuthRequest, res: Response) => {
    const { getMailStatus } = await import("../services/mailService");
    res.status(200).json({ success: true, ...getMailStatus() });
};
