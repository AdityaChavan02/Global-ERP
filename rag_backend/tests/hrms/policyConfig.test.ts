import { describe, it, expect, afterAll } from "vitest";
import { PolicyConfigService } from "../../src/services/policyConfig.service";
import { testPrisma } from "../helpers/testDb";

describe("PolicyConfigService (HRMS spec: policy constants are data, not code)", () => {
    afterAll(async () => {
        await testPrisma.$disconnect();
    });

    it("seeds a known default the first time it's read, and returns it consistently after", async () => {
        const first = await PolicyConfigService.get<number>("leave.el.carry_forward_cap_days");
        expect(first).toBe(45);

        const row = await testPrisma.policyConfig.findUnique({ where: { key: "leave.el.carry_forward_cap_days" } });
        expect(row).not.toBeNull();
        expect(row?.value).toBe(45);

        const second = await PolicyConfigService.get<number>("leave.el.carry_forward_cap_days");
        expect(second).toBe(45);
    });

    it("throws for a genuinely unknown key rather than silently returning undefined", async () => {
        await expect(PolicyConfigService.get("this.key.does.not.exist")).rejects.toThrow();
    });

    it("encodes the confirmed EL cap policy: biennial enforcement, lapse (not encash) on overflow", async () => {
        expect(await PolicyConfigService.get("leave.el.cap_enforcement_cycle_years")).toBe(2);
        expect(await PolicyConfigService.get("leave.el.overflow_treatment")).toBe("LAPSE");
    });

    it("encodes the confirmed late-mark escalation policy: every red day counts, no late-vs-short-hours split", async () => {
        expect(await PolicyConfigService.get("attendance.late_escalation.counts_all_red_days")).toBe(true);
    });

    it("set() updates the value and records an audit log entry with before/after", async () => {
        await PolicyConfigService.set("grievance.sla_days", 7, { userId: 1, actorLabel: "hr@test.com" });
        expect(await PolicyConfigService.get("grievance.sla_days")).toBe(7);

        const auditRows = await testPrisma.auditLog.findMany({
            where: { moduleName: "HRMS.PolicyConfig", recordId: "grievance.sla_days" },
            orderBy: { createdAt: "desc" },
        });
        expect(auditRows.length).toBeGreaterThan(0);
        expect(auditRows[0].newValue).toBe(7);

        // restore default so this test is repeatable across runs
        await PolicyConfigService.set("grievance.sla_days", 5, { actorLabel: "test-cleanup" });
    });

    it("rejects setting a key that isn't in the known policy registry", async () => {
        await expect(PolicyConfigService.set("not.a.real.key", 1, {})).rejects.toThrow();
    });

    it("listAll backfills every known default key so the admin screen is always complete", async () => {
        const all = await PolicyConfigService.listAll();
        const keys = all.map((r) => r.key);
        expect(keys).toContain("leave.cl.annual_days");
        expect(keys).toContain("notice_period.applies_to_interns_contractors");
    });
});
