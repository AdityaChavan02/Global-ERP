import { describe, it, expect, afterAll, vi } from "vitest";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

/**
 * uploadPolicyDocument calls the shared Supabase Storage helper, which has
 * no scratch-environment override (same reasoning as employeeDocument.test.ts)
 * so it's mocked here rather than calling the real thing.
 */
vi.mock("../../src/config/supabase-storage", () => ({
    uploadToStorage: vi.fn(async (buffer: Buffer, originalName: string, mimeType: string, folder: string) => ({
        downloadURL: `https://fake-storage.test/${folder}/${originalName}`,
        storagePath: `${folder}/${originalName}`,
        filename: originalName,
        size: buffer.length,
        type: mimeType,
        folder,
        bucket: "fake-bucket",
    })),
}));

import {
    uploadPolicyDocument,
    listActivePolicyDocuments,
    listAllPolicyDocuments,
    setPolicyDocumentActive,
    acknowledgePolicyDocument,
    getMyAcknowledgmentStatus,
    listAcknowledgmentAudit,
    PolicyDocumentError,
} from "../../src/services/policyDocument.service";

function fakeFile(content = "policy text v1") {
    return { buffer: Buffer.from(content), originalname: "policy.pdf", mimetype: "application/pdf", size: content.length };
}

async function makeEmployee() {
    const empno = testEmpno("POLICY");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Policy Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

describe("Company Policy acknowledgment (tamper-evident digital signature)", () => {
    afterAll(async () => {
        await testPrisma.policyAcknowledgment.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.policyDocument.deleteMany({ where: { title: { startsWith: "TEST Policy" } } });
        await cleanupTestEmployees("TEST-POLICY");
        await testPrisma.$disconnect();
    });

    it("uploading a new version of the same title deactivates the previous version and increments version", async () => {
        const title = `TEST Policy ${Date.now()}`;
        const v1 = await uploadPolicyDocument({ title, file: fakeFile("v1 content") });
        expect(v1.version).toBe(1);
        expect(v1.isActive).toBe(true);

        const v2 = await uploadPolicyDocument({ title, file: fakeFile("v2 content, different") });
        expect(v2.version).toBe(2);
        expect(v2.contentHash).not.toBe(v1.contentHash);

        const reloadedV1 = await testPrisma.policyDocument.findUnique({ where: { id: v1.id } });
        expect(reloadedV1?.isActive).toBe(false);

        const active = await listActivePolicyDocuments();
        expect(active.find((d) => d.id === v2.id)).toBeDefined();
        expect(active.find((d) => d.id === v1.id)).toBeUndefined();
    });

    it("acknowledging snapshots the document's content hash at that moment", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("acknowledge me") });

        const ack = await acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "Policy Test" });

        expect(ack.contentHashAtAcceptance).toBe(doc.contentHash);
        expect(ack.employeeId).toBe(emp.EMPNO);
    });

    it("rejects acknowledging the same document twice (create-only, unique constraint)", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("once only") });

        await acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "Policy Test" });

        await expect(acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "Policy Test" })).rejects.toThrow(PolicyDocumentError);
    });

    it("getMyAcknowledgmentStatus reports acknowledged vs not for each active document", async () => {
        const emp = await makeEmployee();
        const docA = await uploadPolicyDocument({ title: `TEST Policy A ${Date.now()}`, file: fakeFile("doc a") });
        const docB = await uploadPolicyDocument({ title: `TEST Policy B ${Date.now()}`, file: fakeFile("doc b") });
        await acknowledgePolicyDocument({ policyDocumentId: docA.id, employeeId: emp.EMPNO, signatureName: "Policy Test" });

        const status = await getMyAcknowledgmentStatus(emp.EMPNO);
        expect(status.find((d) => d.id === docA.id)?.acknowledged).toBe(true);
        expect(status.find((d) => d.id === docB.id)?.acknowledged).toBe(false);
    });

    it("the audit log includes the employee name and document version for every acknowledgment", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("audited") });
        await acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "Policy Test", ipAddress: "127.0.0.1", userAgent: "vitest" });

        const audit = await listAcknowledgmentAudit();
        const entry = audit.find((a) => a.employeeId === emp.EMPNO && a.policyDocumentId === doc.id);
        expect(entry).toBeDefined();
        expect(entry?.employee.name).toBe(emp.name);
        expect(entry?.policyDocument.version).toBe(1);
        expect(entry?.ipAddress).toBe("127.0.0.1");
    });

    it("requires a typed signature name and stores it (F11)", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("sign me") });

        await expect(
            acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "   " })
        ).rejects.toThrow(/type your full name/i);

        const ack = await acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "  Ada Lovelace  " });
        expect(ack.signatureName).toBe("Ada Lovelace");
    });

    it("stores an effective date on the published document (F11)", async () => {
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("effective"), effectiveDate: "2026-10-01" });
        expect(doc.effectiveDate?.toISOString().slice(0, 10)).toBe("2026-10-01");
    });

    it("retire and reactivate move a policy in and out of the active list without a new version (F11)", async () => {
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("retire me") });

        const retired = await setPolicyDocumentActive({ id: doc.id, isActive: false });
        expect(retired.isActive).toBe(false);
        expect((await listActivePolicyDocuments()).find((d) => d.id === doc.id)).toBeUndefined();
        expect((await listAllPolicyDocuments()).find((d) => d.id === doc.id)).toBeDefined();

        const back = await setPolicyDocumentActive({ id: doc.id, isActive: true });
        expect(back.isActive).toBe(true);
        expect((await listActivePolicyDocuments()).find((d) => d.id === doc.id)).toBeDefined();
    });

    it("refuses acknowledgment of a retired policy (F11)", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("closed") });
        await setPolicyDocumentActive({ id: doc.id, isActive: false });

        await expect(
            acknowledgePolicyDocument({ policyDocumentId: doc.id, employeeId: emp.EMPNO, signatureName: "Grace Hopper" })
        ).rejects.toThrow(/no longer active/i);
    });

    it("notifies every active employee to sign when a policy is published (F11)", async () => {
        const emp = await makeEmployee();
        const doc = await uploadPolicyDocument({ title: `TEST Policy ${Date.now()}`, file: fakeFile("notify me") });

        const notif = await testPrisma.notification.findFirst({
            where: { recipientEmployeeId: emp.EMPNO, type: "policy_published", relatedEntityId: doc.id },
        });
        expect(notif).not.toBeNull();
        expect(notif?.requiresAction).toBe(true);
    });
});
