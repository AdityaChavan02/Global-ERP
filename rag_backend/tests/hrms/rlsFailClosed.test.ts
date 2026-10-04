import { describe, it, expect, afterEach, vi } from "vitest";

describe("RLS client fail-closed guard", () => {
    const env = { ...process.env };
    afterEach(() => {
        process.env = { ...env };
        vi.resetModules();
    });

    it("refuses to fall back to the BYPASSRLS connection in production", async () => {
        process.env.NODE_ENV = "production";
        delete process.env.RLS_DATABASE_URL;
        const { createRlsClient } = await import("../../src/prisma/rlsClient");
        expect(() => createRlsClient({ empno: "", role: "EMPLOYEE", department_id: "", email: "" } as any))
            .toThrow(/required in production/);
    });

    it("still falls back (with a warning) outside production", async () => {
        process.env.NODE_ENV = "development";
        delete process.env.RLS_DATABASE_URL;
        const { createRlsClient } = await import("../../src/prisma/rlsClient");
        expect(() => createRlsClient({ empno: "", role: "EMPLOYEE", department_id: "", email: "" } as any))
            .not.toThrow();
    });
});
