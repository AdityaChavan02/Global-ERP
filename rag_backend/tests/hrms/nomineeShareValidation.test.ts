import { describe, it, expect } from "vitest";
import { validateNomineeSharesSum100 } from "../../src/utils/nomineeShareValidation";

describe("Nominee share validation (HRMS spec 5.6)", () => {
    it("accepts a single nominee with 100% share", () => {
        const r = validateNomineeSharesSum100([{ nameAddress: "Jane Doe", relationship: "Spouse", shareAmount: "100" }]);
        expect(r.valid).toBe(true);
        expect(r.sum).toBe(100);
    });

    it("accepts multiple nominees whose shares sum to exactly 100", () => {
        const r = validateNomineeSharesSum100([
            { nameAddress: "A", relationship: "Spouse", shareAmount: "60" },
            { nameAddress: "B", relationship: "Child", shareAmount: "40" },
        ]);
        expect(r.valid).toBe(true);
    });

    it("rejects nominees whose shares sum to less than 100", () => {
        const r = validateNomineeSharesSum100([
            { nameAddress: "A", relationship: "Spouse", shareAmount: "60" },
            { nameAddress: "B", relationship: "Child", shareAmount: "30" },
        ]);
        expect(r.valid).toBe(false);
        expect(r.message).toMatch(/100%/);
    });

    it("rejects nominees whose shares sum to more than 100", () => {
        const r = validateNomineeSharesSum100([
            { nameAddress: "A", relationship: "Spouse", shareAmount: "70" },
            { nameAddress: "B", relationship: "Child", shareAmount: "50" },
        ]);
        expect(r.valid).toBe(false);
    });

    it("tolerates a trailing % sign and whitespace", () => {
        const r = validateNomineeSharesSum100([{ nameAddress: "A", relationship: "Spouse", shareAmount: " 100% " }]);
        expect(r.valid).toBe(true);
    });

    it("ignores fully-blank rows (unfilled placeholder rows)", () => {
        const r = validateNomineeSharesSum100([
            { nameAddress: "A", relationship: "Spouse", shareAmount: "100" },
            { nameAddress: "", relationship: "", shareAmount: "", dob: "" },
            { nameAddress: "", relationship: "", shareAmount: "", dob: "" },
        ]);
        expect(r.valid).toBe(true);
    });

    it("treats an empty nominee list as valid (not this validator's job to require nominees)", () => {
        const r = validateNomineeSharesSum100([]);
        expect(r.valid).toBe(true);
    });

    it("rejects a non-numeric share value on a filled-in row", () => {
        const r = validateNomineeSharesSum100([{ nameAddress: "A", relationship: "Spouse", shareAmount: "half" }]);
        expect(r.valid).toBe(false);
        expect(r.message).toMatch(/invalid share/i);
    });

    it("handles undefined/null input gracefully", () => {
        expect(validateNomineeSharesSum100(undefined).valid).toBe(true);
        expect(validateNomineeSharesSum100(null).valid).toBe(true);
    });
});
