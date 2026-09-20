import { describe, it, expect, afterAll, vi } from "vitest";
import { EmployeeDocumentType, DocumentClassification } from "@prisma/client";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

// Same reasoning as employeeDocument.test.ts: the storage helpers read
// production Supabase env vars directly, so they're mocked here - this
// suite exercises the fan-out/ownership/DB layer this service owns.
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
    deleteFromStorage: vi.fn(async () => true),
}));

import { createHrDocument, listHrDocuments, getHrDocumentDetail, deleteHrDocument, HrDocumentError } from "../../src/services/hrDocument.service";
import { setDocumentClassification, EmployeeDocumentError } from "../../src/services/employeeDocument.service";
import { deleteFromStorage } from "../../src/config/supabase-storage";

async function makeEmployee() {
    const empno = testEmpno("HRD");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "HR Document Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

function fakeFile(name = "handbook.pdf") {
    return { buffer: Buffer.from("fake file content"), originalname: name, mimetype: "application/pdf", size: 18 };
}

describe("Document Center - HR (F6)", () => {
    afterAll(async () => {
        await testPrisma.employeeDocument.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.hrDocument.deleteMany({});
        await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-HRD");
        await testPrisma.$disconnect();
    });

    it("rejects an upload with no target (neither assignedToAll nor a list)", async () => {
        await expect(
            createHrDocument({ documentType: EmployeeDocumentType.OTHER, file: fakeFile(), assignedToAll: false, assignedTo: [] })
        ).rejects.toThrow(HrDocumentError);
    });

    it("assigning to a specific list fans out one EmployeeDocument copy per target and notifies each", async () => {
        const a = await makeEmployee();
        const b = await makeEmployee();
        const doc = await createHrDocument({
            documentType: EmployeeDocumentType.OTHER,
            file: fakeFile("policy.pdf"),
            assignedToAll: false,
            assignedTo: [a.EMPNO, b.EMPNO],
            uploadedBy: "hr@globalerp.com",
        });

        expect(doc.assignedToAll).toBe(false);
        expect(doc.assignedTo.sort()).toEqual([a.EMPNO, b.EMPNO].sort());

        const copyA = await testPrisma.employeeDocument.findFirst({ where: { employeeId: a.EMPNO, sourceHrDocumentId: doc.id } });
        const copyB = await testPrisma.employeeDocument.findFirst({ where: { employeeId: b.EMPNO, sourceHrDocumentId: doc.id } });
        expect(copyA).not.toBeNull();
        expect(copyB).not.toBeNull();
        expect(copyA!.storagePath).toBe(copyB!.storagePath);

        const notifA = await testPrisma.notification.findFirst({ where: { recipientEmployeeId: a.EMPNO, type: "hr_document_assigned", relatedEntityId: doc.id } });
        const notifB = await testPrisma.notification.findFirst({ where: { recipientEmployeeId: b.EMPNO, type: "hr_document_assigned", relatedEntityId: doc.id } });
        expect(notifA).not.toBeNull();
        expect(notifB).not.toBeNull();
    });

    it("assignedToAll fans out to every ACTIVE employee, and the detail view reports a count not a list", async () => {
        const a = await makeEmployee();
        const doc = await createHrDocument({
            documentType: EmployeeDocumentType.OTHER,
            file: fakeFile("all-hands.pdf"),
            assignedToAll: true,
            assignedTo: [],
        });
        expect(doc.assignedToAll).toBe(true);
        expect(doc.assignedTo).toEqual([]);

        const copy = await testPrisma.employeeDocument.findFirst({ where: { employeeId: a.EMPNO, sourceHrDocumentId: doc.id } });
        expect(copy).not.toBeNull();

        const detail = await getHrDocumentDetail(doc.id);
        expect(detail?.assignedEmployees).toBeNull();
        expect(detail?.assignedCount).toBeGreaterThan(0);
    });

    it("lists every HR upload newest first", async () => {
        const before = await listHrDocuments();
        const a = await makeEmployee();
        await createHrDocument({ documentType: EmployeeDocumentType.OTHER, file: fakeFile("newest.pdf"), assignedToAll: false, assignedTo: [a.EMPNO] });
        const after = await listHrDocuments();
        expect(after.length).toBe(before.length + 1);
        expect(after[0].filename).toBe("newest.pdf");
    });

    it("an employee can only classify their own document", async () => {
        const a = await makeEmployee();
        const b = await makeEmployee();
        const doc = await createHrDocument({ documentType: EmployeeDocumentType.OTHER, file: fakeFile("mine.pdf"), assignedToAll: false, assignedTo: [a.EMPNO] });
        const copy = (await testPrisma.employeeDocument.findFirst({ where: { employeeId: a.EMPNO, sourceHrDocumentId: doc.id } }))!;

        const updated = await setDocumentClassification(copy.id, a.EMPNO, DocumentClassification.COMPANY);
        expect(updated.classification).toBe("COMPANY");

        await expect(setDocumentClassification(copy.id, b.EMPNO, DocumentClassification.PERSONAL)).rejects.toThrow(EmployeeDocumentError);
    });

    it("deleting an HR document removes every fanned-out copy too", async () => {
        const a = await makeEmployee();
        const b = await makeEmployee();
        const doc = await createHrDocument({ documentType: EmployeeDocumentType.OTHER, file: fakeFile("retract.pdf"), assignedToAll: false, assignedTo: [a.EMPNO, b.EMPNO] });

        await deleteHrDocument(doc.id, "hr@globalerp.com");

        expect(deleteFromStorage).toHaveBeenCalledWith(doc.storagePath);
        const remainingMaster = await testPrisma.hrDocument.findUnique({ where: { id: doc.id } });
        const remainingCopies = await testPrisma.employeeDocument.findMany({ where: { sourceHrDocumentId: doc.id } });
        expect(remainingMaster).toBeNull();
        expect(remainingCopies).toHaveLength(0);
    });

    it("rejects deleting an HR document that doesn't exist", async () => {
        await expect(deleteHrDocument("00000000-0000-0000-0000-000000000000")).rejects.toThrow(HrDocumentError);
    });
});
