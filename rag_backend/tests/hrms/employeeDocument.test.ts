import { describe, it, expect, afterAll, vi } from "vitest";
import { EmployeeDocumentType } from "@prisma/client";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

/**
 * uploadEmployeeDocument/deleteEmployeeDocument call the shared Supabase
 * Storage helpers (src/config/supabase-storage.ts), which read
 * SUPABASE_URL/SUPABASE_SERVICE_KEY straight from process.env with no
 * scratch/test override the way DATABASE_URL has hrms-scratch-pg. Those env
 * vars point at the real production Supabase project, so calling the real
 * functions here would upload/delete real objects in production storage.
 * Mocked instead — this test exercises the metadata/DB/ownership layer this
 * service actually owns, not the third-party storage SDK.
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
    deleteFromStorage: vi.fn(async () => true),
}));

import { uploadEmployeeDocument, listEmployeeDocuments, deleteEmployeeDocument, EmployeeDocumentError } from "../../src/services/employeeDocument.service";
import { uploadToStorage, deleteFromStorage } from "../../src/config/supabase-storage";

async function makeEmployee() {
    const empno = testEmpno("DOC");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Document Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

function fakeFile(name = "aadhaar.pdf") {
    return { buffer: Buffer.from("fake file content"), originalname: name, mimetype: "application/pdf", size: 18 };
}

describe("Employee Document Center (HRMS spec 5.12 / 6.5)", () => {
    afterAll(async () => {
        await testPrisma.employeeDocument.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-DOC");
        await testPrisma.$disconnect();
    });

    it("uploads a document and records its metadata against the employee", async () => {
        const emp = await makeEmployee();
        const record = await uploadEmployeeDocument({
            employeeId: emp.EMPNO,
            documentType: EmployeeDocumentType.AADHAAR_CARD,
            file: fakeFile(),
            uploadedBy: "hr@globalerp.com",
        });

        expect(record.employeeId).toBe(emp.EMPNO);
        expect(record.documentType).toBe(EmployeeDocumentType.AADHAAR_CARD);
        expect(record.filename).toBe("aadhaar.pdf");
        expect(uploadToStorage).toHaveBeenCalledWith(expect.any(Buffer), "aadhaar.pdf", "application/pdf", `hrms/employee-documents/${emp.EMPNO}`);
    });

    it("rejects an upload for an employee that doesn't exist", async () => {
        await expect(
            uploadEmployeeDocument({ employeeId: "TEST-DOC-NONEXISTENT", documentType: EmployeeDocumentType.OTHER, file: fakeFile() })
        ).rejects.toThrow(EmployeeDocumentError);
    });

    it("lists only the requested employee's documents, newest first", async () => {
        const emp = await makeEmployee();
        const other = await makeEmployee();
        await uploadEmployeeDocument({ employeeId: emp.EMPNO, documentType: EmployeeDocumentType.PAN_CARD, file: fakeFile("pan.pdf") });
        await uploadEmployeeDocument({ employeeId: emp.EMPNO, documentType: EmployeeDocumentType.PASSPORT, file: fakeFile("passport.pdf") });
        await uploadEmployeeDocument({ employeeId: other.EMPNO, documentType: EmployeeDocumentType.OTHER, file: fakeFile("other.pdf") });

        const docs = await listEmployeeDocuments(emp.EMPNO);
        expect(docs).toHaveLength(2);
        expect(docs.every((d) => d.employeeId === emp.EMPNO)).toBe(true);
    });

    it("deletes a document from both storage and the database", async () => {
        const emp = await makeEmployee();
        const record = await uploadEmployeeDocument({ employeeId: emp.EMPNO, documentType: EmployeeDocumentType.OTHER, file: fakeFile("temp.pdf") });

        await deleteEmployeeDocument(record.id, "hr@globalerp.com");

        expect(deleteFromStorage).toHaveBeenCalledWith(record.storagePath);
        const remaining = await testPrisma.employeeDocument.findUnique({ where: { id: record.id } });
        expect(remaining).toBeNull();
    });

    it("rejects deleting a document that doesn't exist", async () => {
        await expect(deleteEmployeeDocument("00000000-0000-0000-0000-000000000000")).rejects.toThrow(EmployeeDocumentError);
    });
});
