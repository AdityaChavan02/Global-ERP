import { describe, it, expect } from "vitest";
import * as path from "path";
import { resolveInside, safeFolder } from "../../src/config/supabase-storage";

const base = path.resolve("/srv/uploads/bucket");

describe("storage path guard", () => {
    it("resolves ordinary relative paths inside the bucket", () => {
        expect(resolveInside(base, "documents/1700000000_cv.pdf")).toBe(path.join(base, "documents", "1700000000_cv.pdf"));
        expect(resolveInside(base, "")).toBe(base);
    });

    it("rejects paths that climb out of the bucket", () => {
        expect(() => resolveInside(base, "../etc/passwd")).toThrow(/Invalid storage path/);
        expect(() => resolveInside(base, "documents/../../secret")).toThrow(/Invalid storage path/);
        expect(() => resolveInside(base, "/etc/passwd")).toThrow(/Invalid storage path/);
    });

    it("rejects a sibling folder that merely shares the bucket's name as a prefix", () => {
        expect(() => resolveInside(base, "../bucket-evil/x")).toThrow(/Invalid storage path/);
    });

    it("marks the error so routes can answer 400 instead of 500", () => {
        try {
            resolveInside(base, "../x");
            throw new Error("should have thrown");
        } catch (e: any) {
            expect(e.code).toBe("INVALID_PATH");
        }
    });

    it("accepts plain folder names and nested folders", () => {
        expect(safeFolder("documents")).toBe("documents");
        expect(safeFolder("hrms/hr-docs")).toBe("hrms/hr-docs");
        expect(safeFolder("/invoices/")).toBe("invoices");
    });

    it("rejects dots, traversal, spaces, empty names and odd characters in a folder name", () => {
        for (const bad of ["..", "../x", "a/../b", "a b", "a.b", "", "///", "a\\b", "a%2e%2e", "x;rm"]) {
            expect(() => safeFolder(bad), `folder "${bad}"`).toThrow(/Invalid folder name/);
        }
    });
});
