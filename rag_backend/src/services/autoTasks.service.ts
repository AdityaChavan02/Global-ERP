import prisma from "../prisma/client";
import { resolveApproverCandidatesBatch } from "./approvalWorkflow.service";
import { ApprovalStatus } from "@prisma/client";

// Automatic task creation. Pending action items that would otherwise need the
// user to remember and hand-create a task become a task in the owner's list.
//
//  - upsert keyed by `autoSource` so an item never spawns two tasks
//  - the moment the user edits or completes the task, autoSource is cleared
//    (in the task controller) so we never touch it again
//  - when the underlying item is resolved, the still-pristine auto-task is
//    archived
//
// Runs on the bypass client: a scheduled / event context has no request
// identity and it writes into other people's task lists.

type EnsureInput = {
    owner: string;          // EMPNO
    source: string;         // dedup key, unique per (item, owner)
    kind: string;           // "agreement-sign" | "approval" | "interview-round" | "asset-return" | ...
    title: string;
    description?: string;
    dueDate?: string | null;
    priority?: "NONE" | "NORMAL" | "HIGH" | "URGENT";
};

async function ensureTask(input: EnsureInput): Promise<string | undefined> {
    // Upsert on the unique autoSource. Edited/completed tasks have autoSource
    // cleared to null (in the task controller), so `where: { autoSource }` only
    // ever matches a still-pristine auto-task - safe to overwrite. Atomic, so a
    // daily sweep racing an event hook cannot double-create.
    try {
        const task = await prisma.task.upsert({
            where: { autoSource: input.source },
            update: {
                title: input.title,
                description: input.description ?? undefined,
                dueDate: input.dueDate ?? undefined,
                archivedAt: null,
            },
            create: {
                title: input.title,
                description: input.description ?? null,
                dueDate: input.dueDate ?? null,
                priority: (input.priority as never) ?? "NORMAL",
                createdBy: input.owner,
                autoSource: input.source,
                autoKind: input.kind,
                tags: ["auto"],
                assignees: { create: { employeeId: input.owner } },
            },
        });
        return task.id;
    } catch (e) {
        // a concurrent create won the unique race; the row now exists
        if ((e as { code?: string }).code === "P2002") {
            return (await prisma.task.findUnique({ where: { autoSource: input.source } }))?.id;
        }
        throw e;
    }
}

/** Archive the auto-task for a source, but only if the user never touched it. */
async function resolveTask(source: string) {
    await prisma.task.updateMany({
        where: { autoSource: source, completedAt: null },
        data: { archivedAt: new Date(), status: "COMPLETE" as never, completedAt: new Date() },
    });
}

export class AutoTasks {
    /** Every CEO gets a "sign the employment agreement" task. */
    static async onAgreementNeedsCeo(agreement: { id: string; candidateName: string }) {
        const ceos = await prisma.user.findMany({ where: { is_ceo: true }, select: { employee_id: true } });
        for (const c of ceos) {
            if (!c.employee_id) continue;
            try {
                const { NotificationService } = await import("./notification.service");
                await NotificationService.send({
                    recipientEmployeeId: c.employee_id, type: "agreement_signature", severity: "warning", requiresAction: true,
                    title: `Sign the employment agreement for ${agreement.candidateName}`, body: "HR has approved it.",
                    relatedEntityType: "Agreement", relatedEntityId: agreement.id, dedupeKey: `agreement-sign:${agreement.id}`,
                }).catch(() => undefined);
                await ensureTask({
                    owner: c.employee_id,
                    source: `agreement-sign:${agreement.id}:${c.employee_id}`,
                    kind: "agreement-sign",
                    title: `Sign the employment agreement for ${agreement.candidateName}`,
                    description: "Open HR Management > Agreements to review and sign.",
                    priority: "HIGH",
                });
            } catch (e) {
                console.error("[autoTasks.onAgreementNeedsCeo]", agreement.id, c.employee_id, e);
            }
        }
    }
    static async onAgreementSignedByCeo(agreementId: string) {
        const ceos = await prisma.user.findMany({ where: { is_ceo: true }, select: { employee_id: true } });
        for (const c of ceos) if (c.employee_id) await resolveTask(`agreement-sign:${agreementId}:${c.employee_id}`);
    }

    /** Pending leave / comp-off / reimbursement requests -> a task for each
     * current-stage approver; resolve once the request leaves PENDING. */
    static async syncApprovals() {
        const pending = await prisma.approvalRequest.findMany({
            where: { status: ApprovalStatus.PENDING },
            include: { applicant: { select: { name: true } } },
        });
        const approversByRequest = await resolveApproverCandidatesBatch(
            pending.map((r) => ({ id: r.id, applicantId: r.applicantId, stage: r.stages[r.currentStageIndex] })),
        );
        const seen = new Set<string>();
        let complete = true;
        for (const req of pending) {
            try {
                for (const empno of approversByRequest.get(req.id) ?? []) {
                    const src = `approval:${req.id}:${empno}`;
                    seen.add(src);
                    await ensureTask({
                        owner: empno,
                        source: src,
                        kind: "approval",
                        title: `Approve or reject a ${req.entityType.toLowerCase().replace(/_/g, " ")} request from ${req.applicant.name}`,
                        description: "Open the relevant HR screen (Leave, Reimbursements, ...) to decide.",
                        priority: "HIGH",
                    });
                }
            } catch (e) {
                complete = false;
                console.error("[autoTasks.syncApprovals]", req.id, e);
            }
        }
        // Only reconcile stale tasks when every pending request was examined -
        // otherwise `seen` is short and we would wrongly archive a live
        // approver's task.
        if (!complete) return;
        const live = await prisma.task.findMany({
            where: { autoKind: "approval", archivedAt: null, autoSource: { not: null } },
            select: { autoSource: true },
        });
        for (const t of live) if (!seen.has(t.autoSource!)) await resolveTask(t.autoSource!);
    }

    /** An interview round that has cleared the previous one but has no schedule. */
    static async syncInterviewRounds() {
        const rounds = await prisma.interviewRound.findMany({
            where: { status: "Pending", scheduledAt: null },
            include: { candidate: { select: { name: true, positionTitle: true, createdBy: true } } },
        });
        for (const r of rounds) {
            if (!r.candidate.createdBy) continue;
            try {
                await ensureTask({
                    owner: r.candidate.createdBy,
                    source: `interview-round:${r.id}`,
                    kind: "interview-round",
                    title: `Schedule round ${r.roundNumber} for ${r.candidate.name} (${r.candidate.positionTitle})`,
                    description: "Open HR Management > Recruitment > Interview Tracker.",
                    priority: "NORMAL",
                });
            } catch (e) {
                console.error("[autoTasks.syncInterviewRounds] round", r.id, e);
            }
        }
        // resolve the ones that got scheduled or decided
        const stale = await prisma.task.findMany({
            where: { autoKind: "interview-round", archivedAt: null, autoSource: { not: null } },
            select: { autoSource: true },
        });
        for (const t of stale) {
            const id = t.autoSource!.split(":")[1];
            const round = await prisma.interviewRound.findUnique({ where: { id } });
            if (!round || round.status !== "Pending" || round.scheduledAt) await resolveTask(t.autoSource!);
        }
    }

    /** Daily catch-up sweep. Individual events call the specific hooks above;
     * this reconciles anything the event path missed (server was down, an
     * approval stage advanced, a task the user quietly completed). */
    static async sweep() {
        await this.syncInterviewRounds().catch((e) => console.error("[autoTasks.sweep] syncInterviewRounds", e));
        await this.syncApprovals().catch((e) => console.error("[autoTasks.sweep] syncApprovals", e));

        // agreements still awaiting the CEO
        const pending = await prisma.agreement.findMany({ where: { status: "HrApproved" }, select: { id: true, candidateName: true } });
        for (const a of pending) await this.onAgreementNeedsCeo(a).catch((e) => console.error("[autoTasks.sweep] onAgreementNeedsCeo", a.id, e));
        // agreements the CEO has since signed -> clear any lingering sign tasks
        const signed = await prisma.agreement.findMany({ where: { status: { not: "HrApproved" } }, select: { id: true } });
        for (const a of signed) await this.onAgreementSignedByCeo(a.id).catch((e) => console.error("[autoTasks.sweep] onAgreementSignedByCeo", a.id, e));
    }
}
