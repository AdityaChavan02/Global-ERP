import { describe, it, expect } from "vitest";
import { sanitizeCsvCell, toCsv } from "../../src/utils/csvExport";

describe("CSV formula injection sanitization (OWASP)", () => {
    it.each(["=SUM(A1:A10)", "+cmd|'/c calc'!A1", "-2+3", "@SUM(1+1)"])(
        "prefixes a leading apostrophe for value starting with a formula trigger char: %s",
        (raw) => {
            const sanitized = sanitizeCsvCell(raw);
            expect(sanitized.startsWith("'")).toBe(true);
            expect(sanitized).toBe(`'${raw}`);
        }
    );

    it("leaves an ordinary value untouched", () => {
        expect(sanitizeCsvCell("Jane Doe")).toBe("Jane Doe");
    });

    it("quotes values containing commas", () => {
        expect(sanitizeCsvCell("Doe, Jane")).toBe('"Doe, Jane"');
    });

    it("escapes embedded quotes", () => {
        expect(sanitizeCsvCell('Say "hi"')).toBe('"Say ""hi"""');
    });

    it("handles null/undefined as empty string", () => {
        expect(sanitizeCsvCell(null)).toBe("");
        expect(sanitizeCsvCell(undefined)).toBe("");
    });

    it("neutralizes a formula-injection payload even inside a full row via toCsv", () => {
        const csv = toCsv(
            [{ name: "=HYPERLINK(\"http://evil\")", dept: "Eng" }],
            [{ key: "name", header: "Name" }, { key: "dept", header: "Dept" }]
        );
        const dataLine = csv.split("\r\n")[1];
        // The cell also contains embedded quotes (from the payload itself),
        // so it gets standard CSV quote-wrapping too — the neutralizing
        // apostrophe must still be the first character *inside* that quoted
        // field, which is what actually defeats formula execution on open.
        expect(dataLine.startsWith('"\'=HYPERLINK')).toBe(true);
    });
});
