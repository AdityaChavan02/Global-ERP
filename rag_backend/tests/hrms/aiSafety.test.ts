import { describe, it, expect, afterEach } from "vitest";
import { assertExternalAiAllowed, externalAiFetch } from "../../src/config/externalAi";
import { validateAndSanitizeSQL } from "../../src/services/rag/databaseService/sqlValidatorService";

describe("external AI opt-in", () => {
    const original = process.env.ALLOW_EXTERNAL_AI;
    afterEach(() => { process.env.ALLOW_EXTERNAL_AI = original; });

    it("blocks outside AI calls unless explicitly allowed", () => {
        delete process.env.ALLOW_EXTERNAL_AI;
        expect(() => assertExternalAiAllowed("test")).toThrow(/External AI is disabled/);
        expect(() => externalAiFetch("https://example.invalid")).toThrow(/External AI is disabled/);
    });

    it("allows them only when ALLOW_EXTERNAL_AI=true", () => {
        process.env.ALLOW_EXTERNAL_AI = "true";
        expect(() => assertExternalAiAllowed("test")).not.toThrow();
    });
});

describe("generated SQL guard", () => {
    it("rejects queries that touch credentials", () => {
        expect(validateAndSanitizeSQL(`SELECT username, password_hash FROM "User"`).isValid).toBe(false);
        expect(validateAndSanitizeSQL(`SELECT * FROM "RefreshToken"`).isValid).toBe(false);
        expect(validateAndSanitizeSQL(`SELECT pg_read_file('/etc/passwd')`).isValid).toBe(false);
    });

    it("still allows ordinary read queries and blocks writes", () => {
        expect(validateAndSanitizeSQL(`SELECT "name" FROM "Employee" LIMIT 5`).isValid).toBe(true);
        expect(validateAndSanitizeSQL(`UPDATE "Employee" SET "name" = 'x'`).isValid).toBe(false);
    });
});
