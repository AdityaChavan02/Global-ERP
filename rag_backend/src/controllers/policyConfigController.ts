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
        await PolicyConfigService.set(key as string, value, {
            userId: req.user?.id,
            actorLabel: req.user?.email,
        });
        res.status(200).json({ success: true });
    } catch (error: any) {
        res.status(400).json({ success: false, message: error?.message ?? "Failed to update policy config." });
    }
};
