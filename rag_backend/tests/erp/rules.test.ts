import { describe, it, expect } from "vitest";
import { fyLabel, renderNumber, checkInvoiceNumber, validGstin, convert, rupeesInWords, allocate, panOfGstin } from "../../src/erp/rules";

describe("numbering", () => {
  it("financial year rolls on 1 April", () => {
    expect(fyLabel(new Date(2027, 2, 31))).toBe("2627");
    expect(fyLabel(new Date(2027, 3, 1))).toBe("2728");
  });
  it("renders tokens and pads", () => {
    expect(renderNumber("INV/{SITE}/{FY}/{N:5}", { n: 31, site: "PUN", fy: "2627", date: new Date(2026, 5, 1) })).toBe("INV/PUN/2627/00031");
  });
  it("rejects unknown tokens", () => {
    expect(() => renderNumber("X{BAD}", { n: 1, fy: "2627", date: new Date() })).toThrow();
  });
  it("GST invoice number limit is 16 chars", () => {
    expect(checkInvoiceNumber("INV/PUN/2627/00031")).toMatch(/18 characters/);
    expect(checkInvoiceNumber("INV/PUN/2627/031")).toBeNull();
    expect(checkInvoiceNumber("INV 1")).toMatch(/may only use/);
  });
});

describe("GSTIN", () => {
  // 27AAPFU0939F1ZV is a widely published sample with a valid check character.
  it("accepts a valid one and rejects a changed digit", () => {
    expect(validGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(validGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(validGstin("27AAPFU0939F1Z")).toBe(false);
  });
  it("embeds the PAN", () => expect(panOfGstin("27AAPFU0939F1ZV")).toBe("AAPFU0939F"));
});

describe("units", () => {
  const kg = { dimension: "mass", to_base: 1000 }, g = { dimension: "mass", to_base: 1 }, nos = { dimension: "count", to_base: 1 };
  it("converts within a dimension", () => expect(convert(2.5, kg, g)).toBe(2500));
  it("refuses across dimensions", () => expect(() => convert(1, kg, nos)).toThrow(/item-specific/));
});

describe("money words and allocation", () => {
  it("uses lakh/crore grouping", () => {
    expect(rupeesInWords(12345678)).toBe("One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees and Seventy Eight Paise Only");
    expect(rupeesInWords(1_00_00_000_00)).toBe("One Crore Rupees Only");
    expect(rupeesInWords(0)).toBe("Zero Rupees Only");
  });
  it("allocation never loses a paisa", () => {
    for (const [t, w] of [[10000, [1, 1, 1]], [1, [3, 3, 3]], [99999, [5, 7, 11, 13]]] as [number, number[]][]) {
      const out = allocate(t, w);
      expect(out.reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
});
