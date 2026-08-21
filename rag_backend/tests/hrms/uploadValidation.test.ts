import { describe, it, expect } from "vitest";
import { isAllowedDocumentUpload } from "../../src/utils/uploadValidation";

describe("Document upload validation (HRMS spec 5.4/6.6, Security Checklist)", () => {
    it("accepts a PDF", () => {
        expect(isAllowedDocumentUpload({ originalname: "aadhaar.pdf", mimetype: "application/pdf" }).ok).toBe(true);
    });

    it("accepts JPG/PNG/WEBP images", () => {
        expect(isAllowedDocumentUpload({ originalname: "photo.jpg", mimetype: "image/jpeg" }).ok).toBe(true);
        expect(isAllowedDocumentUpload({ originalname: "photo.png", mimetype: "image/png" }).ok).toBe(true);
        expect(isAllowedDocumentUpload({ originalname: "photo.webp", mimetype: "image/webp" }).ok).toBe(true);
    });

    it("rejects an executable disguised with a document-like name", () => {
        const r = isAllowedDocumentUpload({ originalname: "resume.exe", mimetype: "application/x-msdownload" });
        expect(r.ok).toBe(false);
    });

    it("rejects a mismatched extension/content-type pair (extension says pdf, mimetype says something else)", () => {
        const r = isAllowedDocumentUpload({ originalname: "aadhaar.pdf", mimetype: "application/javascript" });
        expect(r.ok).toBe(false);
    });

    it("rejects a script file with an allowed-looking extension spoofed in mimetype only", () => {
        // extension itself is the disallowed part here
        const r = isAllowedDocumentUpload({ originalname: "script.js", mimetype: "application/pdf" });
        expect(r.ok).toBe(false);
    });

    it("rejects HTML/SVG (XSS-capable) uploads", () => {
        expect(isAllowedDocumentUpload({ originalname: "x.html", mimetype: "text/html" }).ok).toBe(false);
        expect(isAllowedDocumentUpload({ originalname: "x.svg", mimetype: "image/svg+xml" }).ok).toBe(false);
    });
});
