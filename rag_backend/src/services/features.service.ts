import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { advanceAccount } from "./advanceAccount.service";
import { advanceEmiEnabled, emiPlans } from "./emi.service";

/**
 * Features the admin switches on in Policy Configuration. When one is on, the people it applies to see a one-time
 * "What's new" notice at their next sign-in. Nobody else sees it, and it never repeats once dismissed.
 */
export interface FeatureNotice { id: string; title: string; body: string; steps: string[] }

const EVERYONE = async (_e: string) => true;
const NOTICES: Record<string, { key?: string; notice: FeatureNotice; appliesTo: (empNo: string) => Promise<boolean> }> = {
    advance_emi: {
        key: "feature.advance_emi.enabled",
        notice: {
            id: "advance_emi",
            title: "Advance and EMI, now in your profile",
            body: "See what you owe on your salary advance and bank EMI in one place, and choose how to pay the advance back.",
            steps: [
                "Open your profile and choose the Advance tab.",
                "See what you took, what you paid back and what is pending.",
                "Pay back from salary, or use days of earned leave or arrears instead. The value of each day is shown.",
                "Your bank EMI, if any, is listed with what comes off your payslip each month.",
            ],
        },
        appliesTo: async (empNo) => {
            const [acc, plans] = await Promise.all([advanceAccount(empNo), emiPlans([empNo])]);
            return acc.history.length > 0 || plans.length > 0;
        },
    },
    dsi: {
        key: "feature.dsi.enabled",
        notice: {
            id: "dsi",
            title: "New: DSI, Daily Small Improvements",
            body: "Show the small improvements you make at work, with a before and after picture. Everyone is told, and your improvements are seen at approval time.",
            steps: [
                "Open DSI from the menu under Work and growth.",
                "Add a before picture and an after picture.",
                "Write what was wrong, and what is better now.",
                "Post it. The date and time are saved and everyone is notified.",
            ],
        },
        appliesTo: EVERYONE,
    },
    // Tasks is on for everyone; there is no switch for it.
    mgmt_tasks: {
        notice: {
            id: "mgmt_tasks",
            title: "New: Tasks",
            body: "Work that is waiting on you now shows in one place, and you get a notification when something is passed to you.",
            steps: [
                "Open Tasks: on a phone it is in the bottom bar, on a computer it is in the menu.",
                "Tap the round icon on a task to change its status.",
                "Tap the note count to read and add notes.",
            ],
        },
        appliesTo: EVERYONE,
    },
};

export async function featureOn(id: string): Promise<boolean> {
    const f = NOTICES[id];
    return !!f && (!f.key || (await PolicyConfigService.get<boolean>(f.key)) === true);
}

export async function whatsNewFor(empNo: string): Promise<FeatureNotice[]> {
    const seen = new Set((await prisma.$queryRaw<{ feature_key: string }[]>`select feature_key from hr_feature_seen where employee_id = ${empNo}`).map((r) => r.feature_key));
    const out: FeatureNotice[] = [];
    for (const [id, f] of Object.entries(NOTICES)) {
        if (seen.has(id) || !(await featureOn(id)) || !(await f.appliesTo(empNo))) continue;
        out.push(f.notice);
    }
    return out;
}

export async function markSeen(empNo: string, id: string): Promise<boolean> {
    if (!NOTICES[id]) return false;
    await prisma.$executeRaw`insert into hr_feature_seen (employee_id, feature_key) values (${empNo}, ${id}) on conflict do nothing`;
    return true;
}

/** Whether the Advance tab shows for this person: feature on and they have an advance or an EMI. */
export async function advanceTabFor(empNo: string): Promise<boolean> {
    return (await advanceEmiEnabled()) && (await NOTICES.advance_emi.appliesTo(empNo));
}
