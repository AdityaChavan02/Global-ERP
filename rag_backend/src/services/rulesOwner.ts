import { NextFunction, Response } from "express";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * Who may change the company's setup and rules: Policy Configuration, Access & Roles and Company Settings. One person
 * (finance), whatever access anyone else holds - owner's decision, 2026-11-29. Everyone else with those pages may look.
 */
export async function rulesOwnerEmpno(): Promise<string> {
    return (await PolicyConfigService.get<string>("access.configurer_empno")) || "EMP006";
}

export async function isRulesOwner(empno: string | null | undefined): Promise<boolean> {
    return !!empno && empno === (await rulesOwnerEmpno());
}

async function nameOf(empno: string): Promise<string> {
    return (await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } }))?.name?.trim() || empno;
}

export async function rulesOwnerOnly(req: any, res: Response, next: NextFunction) {
    if (req.method === "GET" || req.method === "HEAD") return next();
    try {
        if (await isRulesOwner(req.user?.employee_id)) return next();
        return res.status(403).json({ success: false, message: `Only ${await nameOf(await rulesOwnerEmpno())} can change the setup and rules.` });
    } catch (e) { next(e); }
}

/**
 * An urgent notice to every senior-management login. These logins often have no employee record; they still receive
 * notifications (that was the reason none ever reached them).
 */
export async function alertSeniorManagement(title: string, body: string, dedupeKey: string): Promise<number> {
    const { NotificationService } = await import("./notification.service");
    const seniors = await prisma.user.findMany({ where: { role: { in: ["MANAGEMENT", "SENIOR_MANAGER", "DIRECTOR"] as any } }, select: { employee_id: true } });
    let sent = 0;
    for (const s of seniors) {
        if (!s.employee_id) continue;
        const made = await NotificationService.send({
            recipientEmployeeId: s.employee_id, type: "policy_changed", severity: "critical", requiresAction: false,
            title: `Urgent: ${title}`, body, relatedEntityType: "Rules", relatedEntityId: dedupeKey,
            dedupeKey: `rules:${dedupeKey}:${s.employee_id}`,
        }).catch((e: unknown) => { console.error("[rules] could not alert", s.employee_id, e); return null; });
        if (made) sent++;
    }
    return sent;
}

/** Whoever made the change, by name. */
export async function alertRuleChange(byEmpno: string | null | undefined, what: string): Promise<void> {
    try {
        const by = byEmpno ? await nameOf(byEmpno) : "Someone";
        await alertSeniorManagement("setup or rules changed", `${by} ${what}.`, `${Date.now()}:${Math.round(Math.random() * 1e6)}`);
    } catch (e) {
        console.error("[rules] alert failed:", e);
    }
}
