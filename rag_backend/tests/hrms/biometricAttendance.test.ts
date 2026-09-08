import { describe, it, expect, afterAll } from "vitest";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { ingestPunches, reconcile, ParsedPunch } from "../../src/services/biometricAttendance.service";

// Policy defaults (policyConfig.service.ts): shift 09:30-18:30, grace 15 min,
// min daily hours 9. September 2026 is untouched by other suites.
function at(day: number, hh: number, mm: number): Date {
    return new Date(2026, 8, day, hh, mm, 0, 0);
}
const punch = (deviceUserId: string, d: Date): ParsedPunch => ({
    deviceUserId, punchAt: d, deviceStatus: "0", verifyMode: "1", rawLine: `${deviceUserId}\t${d.toISOString()}`,
});

const SN = "TEST-ESSL-01";

describe("Biometric attendance ingestion", () => {
    afterAll(async () => {
        await testPrisma.biometricPunch.deleteMany({ where: { deviceSerial: SN } });
        await testPrisma.biometricEnrollment.deleteMany({ where: { deviceSerial: SN } });
        await testPrisma.attendanceRecord.deleteMany({ where: { employeeId: { startsWith: "TEST-BIO" } } });
        await cleanupTestEmployees("TEST-BIO");
        await testPrisma.$disconnect();
    });

    async function makeEmployee() {
        const EMPNO = testEmpno("BIO");
        return testPrisma.employee.create({ data: { EMPNO, name: "Bio Test", status: "ACTIVE" } });
    }

    it("folds first/last punch of the day into one attendance record", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "101", employeeId: emp.EMPNO } });

        const res = await ingestPunches({
            deviceSerial: SN,
            events: [punch("101", at(10, 9, 12)), punch("101", at(10, 13, 0)), punch("101", at(10, 18, 45))],
        });
        expect(res.stored).toBe(3);
        expect(res.foldedDays).toBe(1);

        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(10, 0, 0) } } });
        expect(rec?.punchIn?.getTime()).toBe(at(10, 9, 12).getTime());
        expect(rec?.punchOut?.getTime()).toBe(at(10, 18, 45).getTime());
        expect(rec?.source).toBe("device");
        expect(rec?.isLate).toBe(false);        // 09:12 is inside the 09:30+15 grace... actually before shift
        expect(rec?.isShortHours).toBe(false);  // ~9.55h >= 9
        expect(rec?.isRedDay).toBe(false);
    });

    it("is idempotent - re-sending the same batch changes nothing", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "102", employeeId: emp.EMPNO } });
        const batch = { deviceSerial: SN, events: [punch("102", at(11, 9, 55)), punch("102", at(11, 18, 0))] };

        const first = await ingestPunches(batch);
        expect(first.stored).toBe(2);
        const second = await ingestPunches(batch);
        expect(second.stored).toBe(0);
        expect(second.duplicates).toBe(2);

        expect(await testPrisma.biometricPunch.count({ where: { deviceSerial: SN, deviceUserId: "102" } })).toBe(2);
    });

    it("a late arrival + short day is marked red", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "103", employeeId: emp.EMPNO } });
        await ingestPunches({ deviceSerial: SN, events: [punch("103", at(12, 10, 30)), punch("103", at(12, 15, 0))] });

        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(12, 0, 0) } } });
        expect(rec?.isLate).toBe(true);
        expect(rec?.isShortHours).toBe(true);
        expect(rec?.isRedDay).toBe(true);
    });

    it("unmapped punches are held, then resolved + folded by reconcile after enrollment", async () => {
        const emp = await makeEmployee();
        // punches arrive before the enrollment exists
        const res1 = await ingestPunches({ deviceSerial: SN, events: [punch("204", at(13, 9, 20)), punch("204", at(13, 18, 30))] });
        expect(res1.unmapped).toBe(2);
        expect(res1.foldedDays).toBe(0);
        expect(await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(13, 0, 0) } } })).toBeNull();

        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "204", employeeId: emp.EMPNO } });
        const rec = await reconcile({});
        expect(rec.reResolved).toBe(2);

        const row = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(13, 0, 0) } } });
        expect(row?.punchIn?.getTime()).toBe(at(13, 9, 20).getTime());
        expect(row?.punchOut?.getTime()).toBe(at(13, 18, 30).getTime());
    });

    it("an overnight shift folds onto the day it started (05:00 attendance-day cutoff)", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "301", employeeId: emp.EMPNO } });

        // clocks in 21:00 on the 20th, out 02:30 on the 21st
        const res = await ingestPunches({
            deviceSerial: SN,
            events: [punch("301", at(20, 21, 0)), punch("301", at(21, 2, 30))],
        });
        expect(res.stored).toBe(2);
        expect(res.foldedDays).toBe(1); // one attendance day, not two

        const day20 = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(20, 0, 0) } } });
        expect(day20?.punchIn?.getTime()).toBe(at(20, 21, 0).getTime());
        expect(day20?.punchOut?.getTime()).toBe(at(21, 2, 30).getTime());

        // no phantom record on the 21st
        const day21 = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(21, 0, 0) } } });
        expect(day21).toBeNull();
    });

    it("device fold augments a manual record rather than discarding it (source = mixed)", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "105", employeeId: emp.EMPNO } });
        // HR / self-service already recorded a wider window
        await testPrisma.attendanceRecord.create({
            data: { employeeId: emp.EMPNO, date: at(14, 0, 0), punchIn: at(14, 9, 0), punchOut: at(14, 19, 0), source: "manual" },
        });
        await ingestPunches({ deviceSerial: SN, events: [punch("105", at(14, 9, 30)), punch("105", at(14, 18, 0))] });

        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(14, 0, 0) } } });
        expect(rec?.punchIn?.getTime()).toBe(at(14, 9, 0).getTime());   // earlier manual punch kept
        expect(rec?.punchOut?.getTime()).toBe(at(14, 19, 0).getTime()); // later manual punch kept
        expect(rec?.source).toBe("mixed");
    });
});
