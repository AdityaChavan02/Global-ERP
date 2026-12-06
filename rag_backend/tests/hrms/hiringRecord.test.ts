import { describe, expect, it } from "vitest";
import { fillFromHiring } from "../../src/services/hiringRecord.service";
import { documentsPublicUrl, joiningFile } from "../../src/config/supabase-storage";

describe("the employee record after selection", () => {
    it("fills only the blanks from what hiring already knows", () => {
        const out = fillFromHiring({ designation: "Fitter", department: "" }, {
            offer: { designation: "Other", department: "Lab", joining_date: "2027-01-15", annual_ctc: "300000" },
            candidate: { phone: "9000000000" },
            role: { probationMonths: 6 },
        });
        expect(out).toMatchObject({ designation: "Fitter", department: "Lab", dateOfJoining: "2027-01-15", ctcPA: "300000", presentMobile: "9000000000", probationEndDate: "2027-07-15" });
    });

    it("accepts a joining file only from that candidate's own folder", () => {
        const at = (p: string) => `${documentsPublicUrl}/${p}`;
        expect(joiningFile(at("candidate-documents/Lab/cand_1/a.pdf"), "cand_1")?.storagePath).toBe("candidate-documents/Lab/cand_1/a.pdf");
        for (const bad of ["candidate-documents/Lab/cand_2/a.pdf", "hrms/employee-documents/EMP001/a.pdf", "candidate-documents/Lab/cand_1/../../x"]) expect(joiningFile(at(bad), "cand_1")).toBeNull();
        expect(joiningFile("https://example.invalid/a.pdf", "cand_1")).toBeNull();
    });
});
