import prisma from "../prisma/client";
import { preview } from "../utils/preview";

/** What a finished form changes elsewhere. Safe to run again: each part checks what is already there. */
type Data = Record<string, any>;
type Finished = { id: string; kind: string; subjectId: string | null; data: unknown; organizationId: string; createdBy: string };

export async function applyFinishedForm(row: Finished): Promise<void> {
    const data = (row.data ?? {}) as Data;

    if (row.kind === "probation" && row.subjectId) {
        if (data.outcome === "Confirmed") {
            await prisma.employee.updateMany({ where: { EMPNO: row.subjectId, employmentType: "PROBATION" }, data: { employmentType: "PERMANENT" } });
        } else if (data.outcome === "Extended" && data.extendedTill) {
            await prisma.employee.updateMany({ where: { EMPNO: row.subjectId }, data: { probationEndDate: new Date(`${data.extendedTill}T00:00:00Z`) } });
        }
    }

    // Training records are seen by the employee, so they are written only once the new features are released.
    if (row.kind === "training_attendance" && !preview.hrOnly && !data.trainingId) {
        const present = [...new Set<string>((data.participants ?? []).filter((r: Data) => r.attendance === "Present" && r.person).map((r: Data) => String(r.person)))];
        if (!present.length) return;
        await prisma.$transaction(async (tx) => {
            const training = await tx.training.create({
                data: {
                    title: String(data.topic), trainer: data.trainer ?? null, venue: data.venue ?? null, startDate: data.date ?? null, endDate: data.date ?? null,
                    kind: /external/i.test(String(data.trainingType ?? "")) ? "EXTERNAL" : "INTERNAL", status: "COMPLETED", createdBy: row.createdBy, organizationId: row.organizationId,
                    assignments: { create: present.map((employeeId) => ({ employeeId, status: "ATTENDED", assignedBy: row.createdBy, completedAt: data.date ? new Date(`${data.date}T00:00:00Z`) : new Date(), organizationId: row.organizationId })) },
                },
            });
            await tx.hrForm.update({ where: { id: row.id }, data: { data: { ...data, trainingId: training.id } } });
        });
    }

    if (row.kind === "handover" && row.subjectId) {
        const exit = await prisma.exitCase.findUnique({ where: { employeeId: row.subjectId } });
        const list = Array.isArray(exit?.checklist) ? (exit!.checklist as Data[]) : [];
        const activity = "Work handover completed";
        if (exit && !list.some((x) => x.activity === activity && x.done)) {
            const item = { activity, owner: "HR", done: true, remarks: `Handover form ${data.formNo ?? ""} approved`.trim() };
            await prisma.exitCase.update({ where: { id: exit.id }, data: { checklist: [...list.filter((x) => x.activity !== activity), item] } });
        }
        await prisma.exitClearance.updateMany({ where: { empNo: row.subjectId }, data: { knowledgeTransfer: true } });
    }
}

/** Morning catch-up: an exit case opened after the handover, or sheets approved before release. */
export async function applyAllFinishedForms(): Promise<void> {
    for (const row of await prisma.hrForm.findMany({ where: { status: "DONE", kind: { in: ["training_attendance", "handover"] } } })) await applyFinishedForm(row);
}
