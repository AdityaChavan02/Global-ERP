import { describe, expect, it } from "vitest";
import { findGstin, gstinValid, repairGstin, totalsOf } from "../../src/services/invoiceChecks.service";
import { mergeReadings } from "../../src/services/assetInvoiceRead.service";

const GOOD = "27AAPFU0939F1ZV";

describe("GSTIN check", () => {
    it("accepts a real number and rejects a changed character", () => {
        expect(gstinValid(GOOD)).toBe(true);
        expect(gstinValid("27AAPFU0939F1ZW")).toBe(false);
        expect(gstinValid("99")).toBe(false);
    });
    it("repairs look-alike mix-ups only when the check character agrees", () => {
        expect(repairGstin("27AAPFUO939F1ZV")).toBe(GOOD); // O for 0
        expect(repairGstin("27AAPFU0939FIZV")).toBe(GOOD); // I for 1
        expect(repairGstin("27AAPFU0939F1ZX")).toBeNull();
    });
    it("finds it in text", () => {
        expect(findGstin(`Seller GSTIN: 27AAPFUO939F1ZV\nDate`)).toBe(GOOD);
    });
});

describe("totals", () => {
    const inv = "Taxable value 10,000.00\nCGST 9% 900.00\nSGST 9% 900.00\nGrand Total 11,800.00";
    it("add up", () => expect(totalsOf(inv).adds).toBe(true));
    it("are flagged when a digit is misread", () => expect(totalsOf(inv.replace("11,800", "17,800")).adds).toBe(false));
});

describe("two readings", () => {
    const f = (o: object) => ({ name: null, category: null, vendorName: null, vendorGstin: null, invoiceNumber: null, purchaseDate: null, purchaseCost: null, serial: null, warrantyUntil: null, ...o });
    it("takes the one that passes its checks and fills the gaps from the other", () => {
        const a = { f: f({ vendorGstin: "27AAPFU0939F1ZW", invoiceNumber: "INV-1" }), text: "" };
        const b = { f: f({ vendorGstin: GOOD, purchaseCost: 500 }), text: "" };
        const m = mergeReadings(a, b);
        expect(m.vendorGstin).toBe(GOOD);
        expect(m.invoiceNumber).toBe("INV-1");
        expect(m.purchaseCost).toBe(500);
    });
});
