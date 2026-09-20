import { describe, it, expect, afterAll } from "vitest";
import { setFormPdfUrl } from "../../src/controllers/formSubmissionController";
import { createMockReq, createMockRes } from "../helpers/mockExpress";
import { testPrisma } from "../helpers/testDb";

const CANDIDATE_PREFIX = "TEST-FORMPDF-";

describe("F9 - store company-format PDF on an onboarding submission", () => {
    afterAll(async () => {
        await testPrisma.eSISubmission.deleteMany({ where: { candidateId: { startsWith: CANDIDATE_PREFIX } } });
        await testPrisma.ePFSubmission.deleteMany({ where: { candidateId: { startsWith: CANDIDATE_PREFIX } } });
        await testPrisma.nominationSubmission.deleteMany({ where: { candidateId: { startsWith: CANDIDATE_PREFIX } } });
        await testPrisma.$disconnect();
    });

    it("links the uploaded PDF url to the matching ESI submission", async () => {
        const candidateId = `${CANDIDATE_PREFIX}${Date.now()}`;
        await testPrisma.eSISubmission.create({
            data: { candidateId, name: "PDF Candidate", email: "pdf@example.test", formData: { employerCode: "X" } },
        });

        const req = createMockReq({ params: { formType: "esi", candidateId }, body: { pdfUrl: "https://storage.example/onboarding-forms/esi.pdf" } });
        const res = createMockRes();
        await setFormPdfUrl(req, res);

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);

        const stored = await testPrisma.eSISubmission.findFirst({ where: { candidateId } });
        expect(stored?.pdfUrl).toBe("https://storage.example/onboarding-forms/esi.pdf");
    });

    it("rejects a missing pdfUrl", async () => {
        const candidateId = `${CANDIDATE_PREFIX}empty-${Date.now()}`;
        await testPrisma.ePFSubmission.create({
            data: { candidateId, name: "PDF Candidate", email: "pdf@example.test", formData: {} },
        });

        const req = createMockReq({ params: { formType: "epf", candidateId }, body: {} });
        const res = createMockRes();
        await setFormPdfUrl(req, res);

        expect(res.statusCode).toBe(400);
    });

    it("returns 404 when there is no submission for the candidate", async () => {
        const req = createMockReq({ params: { formType: "nomination", candidateId: `${CANDIDATE_PREFIX}nope` }, body: { pdfUrl: "https://x/y.pdf" } });
        const res = createMockRes();
        await setFormPdfUrl(req, res);

        expect(res.statusCode).toBe(404);
    });

    it("rejects an unknown form type", async () => {
        const req = createMockReq({ params: { formType: "banana", candidateId: `${CANDIDATE_PREFIX}x` }, body: { pdfUrl: "https://x/y.pdf" } });
        const res = createMockRes();
        await setFormPdfUrl(req, res);

        expect(res.statusCode).toBe(400);
    });
});
