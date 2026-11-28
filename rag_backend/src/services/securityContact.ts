import { PolicyConfigService } from "./policyConfig.service";
import { NotificationService } from "./notification.service";

/**
 * The person who is told, inside the product, about security matters, data requests and people who cannot sign in
 * (owner's decision, 2026-11-28: the training desk, as notifications rather than email). Change who it is with the
 * policy setting "security.contact_empno".
 */
export async function contactEmpno(): Promise<string> {
    return (await PolicyConfigService.get<string>("security.contact_empno")) || "EMP006";
}

export async function tellContact(n: { title: string; body: string; dedupeKey: string; entityType?: string; entityId?: string; severity?: "info" | "warning" }) {
    try {
        await NotificationService.send({
            recipientEmployeeId: await contactEmpno(),
            type: "security_notice",
            title: n.title,
            body: n.body,
            relatedEntityType: n.entityType ?? "Security",
            relatedEntityId: n.entityId ?? n.dedupeKey,
            severity: n.severity ?? "warning",
            requiresAction: false,
            dedupeKey: n.dedupeKey,
        });
    } catch (e) {
        console.error("[security] could not tell the contact:", e);
    }
}
