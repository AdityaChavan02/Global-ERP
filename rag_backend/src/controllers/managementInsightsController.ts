import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { getManagementInsights } from "../services/managementInsights.service";

export const getManagementInsightsController = async (_req: HrmsRequest, res: Response) => {
    try {
        return res.status(200).json({ success: true, data: await getManagementInsights() });
    } catch (e) {
        console.error("Management insights error:", e);
        return res.status(500).json({ success: false, message: "Could not load the insights." });
    }
};
