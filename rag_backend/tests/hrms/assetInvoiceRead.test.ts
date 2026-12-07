import { describe, it, expect } from "vitest";
import { parseInvoiceText } from "../../src/services/assetInvoiceRead.service";

describe("parseInvoiceText", () => {
  it("reads a typical Indian tax invoice", () => {
    const r = parseInvoiceText(`Sharma Computers Pvt Ltd
GSTIN: 27ABCDE1234F1Z5
TAX INVOICE
Invoice No: SC/2026/0412   Date: 14/11/2026
S.No Description HSN Qty Rate Amount
1 Dell Latitude 3540 Laptop 8471 1 52,500.00 52,500.00
Sub Total 52,500.00
CGST 9% 4,725.00
SGST 9% 4,725.00
Grand Total 61,950.00
Serial No: 7XK2LM3
Warranty: 3 years`);
    expect(r.vendorName).toBe("Sharma Computers Pvt Ltd");
    expect(r.vendorGstin).toBe("27ABCDE1234F1Z5");
    expect(r.invoiceNumber).toBe("SC/2026/0412");
    expect(r.purchaseDate).toBe("2026-11-14");
    expect(r.purchaseCost).toBe(61950);
    expect(r.name).toMatch(/Dell Latitude 3540 Laptop/);
    expect(r.category).toBe("COMPUTER");
    expect(r.serial).toBe("7XK2LM3");
    expect(r.warrantyUntil).toBe("2029-11-14");
  });
  it("returns nulls for nothing", () => {
    expect(parseInvoiceText("").purchaseCost).toBeNull();
  });
});
