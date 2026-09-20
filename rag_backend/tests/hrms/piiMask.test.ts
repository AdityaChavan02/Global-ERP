import { describe, it, expect } from "vitest";
import { maskAadhaar, maskPan, maskBankAccount } from "../../src/utils/piiMask";

describe("PII masking (HRMS spec 3.3)", () => {
    it("masks Aadhaar to only reveal the last 4 digits", () => {
        expect(maskAadhaar("1234 5678 9012")).toBe("XXXX XXXX 9012");
        expect(maskAadhaar("123456789012")).toBe("XXXX XXXX 9012");
    });

    it("masks PAN to only reveal the last 4 characters", () => {
        expect(maskPan("ABCDE1234F")).toBe("XXXXXX234F");
    });

    it("masks bank account to only reveal the last 4 digits", () => {
        expect(maskBankAccount("000123456789")).toBe("XXXX6789");
    });

    it("returns null for null/undefined input rather than throwing", () => {
        expect(maskAadhaar(null)).toBeNull();
        expect(maskAadhaar(undefined)).toBeNull();
        expect(maskPan(null)).toBeNull();
    });
});
