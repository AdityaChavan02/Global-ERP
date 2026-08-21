import prisma from "../prisma/client";

export type NotificationInput = {
    recipientEmployeeId: string;
    type: string;
    title: string;
    body: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    severity?: "info" | "warning" | "critical";
    requiresAction?: boolean;
    /** Caller-constructed deterministic key, e.g. `birthday:2026:EMP123`.
     * Combined with recipientEmployeeId as a DB unique constraint so a
     * scheduled-job retry can never double-send the same alert. */
    dedupeKey: string;
};

export class NotificationService {
    static async send(input: NotificationInput) {
        try {
            return await prisma.notification.create({
                data: {
                    recipientEmployeeId: input.recipientEmployeeId,
                    type: input.type,
                    title: input.title,
                    body: input.body,
                    relatedEntityType: input.relatedEntityType,
                    relatedEntityId: input.relatedEntityId,
                    severity: input.severity ?? "info",
                    requiresAction: input.requiresAction ?? false,
                    dedupeKey: input.dedupeKey,
                },
            });
        } catch (error: any) {
            if (error?.code === "P2002") {
                // Unique constraint hit: already sent. Expected idempotency
                // path on a job retry, not a real failure.
                return null;
            }
            throw error;
        }
    }

    static async listForEmployee(
        empno: string,
        opts: { unreadOnly?: boolean; limit?: number } = {}
    ) {
        return prisma.notification.findMany({
            where: {
                recipientEmployeeId: empno,
                ...(opts.unreadOnly ? { readAt: null } : {}),
            },
            orderBy: [{ requiresAction: "desc" }, { createdAt: "desc" }],
            take: opts.limit ?? 50,
        });
    }

    /** Ownership-scoped: a notification can only be marked read by its own
     * recipient, enforced in the WHERE clause, not just by caller intent. */
    static async markRead(id: string, empno: string) {
        const result = await prisma.notification.updateMany({
            where: { id, recipientEmployeeId: empno },
            data: { readAt: new Date() },
        });
        return result.count > 0;
    }

    static async markActionTaken(id: string, empno: string) {
        const result = await prisma.notification.updateMany({
            where: { id, recipientEmployeeId: empno },
            data: { actionTakenAt: new Date(), readAt: new Date() },
        });
        return result.count > 0;
    }

    static async unreadCount(empno: string) {
        return prisma.notification.count({
            where: { recipientEmployeeId: empno, readAt: null },
        });
    }
}
