import { describe, it, expect, afterAll } from "vitest";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { ingestPunches, reconcile, ParsedPunch } from "../../src/services/biometricAttendance.service";

// Policy defaults (policyConfig.service.ts): shift 09:30-18:30, grace 15 min,
// min daily hours 9. Dates are anchored a few days back from "now" so the
// live-attendance rules apply: a punch >14 days old folds as `backfilled`
// with no penalty, a punch in the future is excluded from punch-out.
// `dayIx` (3..13) is a per-scenario slot => (15 - dayIx) days ago; each
// test uses its own employee so slots may repeat.
function at(dayIx: number, hh: number, mm: number): Date {
    const d = new Date();
    d.setDate(d.getDate() - (15 - dayIx));
    d.setHours(hh, mm, 0, 0);
    return d;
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
        expect(rec?.isLate).toBe(false);        // 09:12 is before shift start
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
        const res1 = await ingestPunches({ deviceSerial: SN, events: [punch("204", at(9, 9, 20)), punch("204", at(9, 18, 30))] });
        expect(res1.unmapped).toBe(2);
        expect(res1.foldedDays).toBe(0);
        expect(await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(9, 0, 0) } } })).toBeNull();

        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "204", employeeId: emp.EMPNO } });
        const rec = await reconcile({});
        expect(rec.reResolved).toBe(2);

        const row = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(9, 0, 0) } } });
        expect(row?.punchIn?.getTime()).toBe(at(9, 9, 20).getTime());
        expect(row?.punchOut?.getTime()).toBe(at(9, 18, 30).getTime());
    });

    it("an overnight shift folds onto the day it started (05:00 attendance-day cutoff)", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "301", employeeId: emp.EMPNO } });

        // clocks in 21:00 on day 4, out 02:30 on day 5 (the next calendar day)
        const res = await ingestPunches({
            deviceSerial: SN,
            events: [punch("301", at(4, 21, 0)), punch("301", at(5, 2, 30))],
        });
        expect(res.stored).toBe(2);
        expect(res.foldedDays).toBe(1); // one attendance day, not two

        const start = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(4, 0, 0) } } });
        expect(start?.punchIn?.getTime()).toBe(at(4, 21, 0).getTime());
        expect(start?.punchOut?.getTime()).toBe(at(5, 2, 30).getTime());

        // no phantom record on the next day
        const next = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(5, 0, 0) } } });
        expect(next).toBeNull();
    });

    it("device fold augments a manual record rather than discarding it (source = mixed)", async () => {
        const emp = await makeEmployee();
        await testPrisma.biometricEnrollment.create({ data: { deviceSerial: SN, deviceUserId: "105", employeeId: emp.EMPNO } });
        // HR / self-service already recorded a wider window
        await testPrisma.attendanceRecord.create({
            data: { employeeId: emp.EMPNO, date: at(8, 0, 0), punchIn: at(8, 9, 0), punchOut: at(8, 19, 0), source: "manual" },
        });
        await ingestPunches({ deviceSerial: SN, events: [punch("105", at(8, 9, 30)), punch("105", at(8, 18, 0))] });

        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(8, 0, 0) } } });
        expect(rec?.punchIn?.getTime()).toBe(at(8, 9, 0).getTime());   // earlier manual punch kept
        expect(rec?.punchOut?.getTime()).toBe(at(8, 19, 0).getTime()); // later manual punch kept
        expect(rec?.source).toBe("mixed");
    });

    it("resolves a punch directly by EMPNO == device code, no enrollment row needed", async () => {
        const emp = await makeEmployee();
        // code sent lower-case with a stray space - normalizeCode fixes it
        const messy = ` ${emp.EMPNO.toLowerCase()} `;
        const res = await ingestPunches({ deviceSerial: SN, events: [punch(messy, at(7, 9, 15)), punch(messy, at(7, 18, 20))] });
        expect(res.unmapped).toBe(0);

        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(7, 0, 0) } } });
        expect(rec?.punchIn?.getTime()).toBe(at(7, 9, 15).getTime());
        expect(rec?.source).toBe("device");
        // stored punch code is canonicalised
        const stored = await testPrisma.biometricPunch.findFirst({ where: { employeeId: emp.EMPNO } });
        expect(stored?.deviceUserId).toBe(emp.EMPNO);
    });

    it("an EXITED employee's punches are stored but never folded", async () => {
        const EMPNO = testEmpno("BIO");
        await testPrisma.employee.create({ data: { EMPNO, name: "Gone", status: "EXITED" } });
        const res = await ingestPunches({ deviceSerial: SN, events: [punch(EMPNO, at(6, 9, 0)), punch(EMPNO, at(6, 18, 0))] });
        expect(res.unmapped).toBe(2);
        expect(res.stored).toBe(2);
        expect(await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: EMPNO, date: at(6, 0, 0) } } })).toBeNull();
    });

    it("a single scan with no punch-out is flagged needs_review", async () => {
        const emp = await makeEmployee();
        await ingestPunches({ deviceSerial: SN, events: [punch(emp.EMPNO, at(3, 9, 40))] });
        const rec = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: at(3, 0, 0) } } });
        expect(rec?.punchOut).toBeNull();
        expect(rec?.needsReview).toBe(true);
        expect(rec?.reviewReason).toContain("missing punch-out");
    });

    it("a future-dated punch is kept raw but excluded from punch-out", async () => {
        const emp = await makeEmployee();
        const okIn = new Date(Date.now() - 3 * 60 * 60 * 1000);  // 3h ago
        const okOut = new Date(Date.now() - 30 * 60 * 1000);     // 30m ago
        const soon = new Date(Date.now() + 60 * 60 * 1000);      // 1h ahead (device clock fast)
        await ingestPunches({ deviceSerial: SN, events: [punch(emp.EMPNO, okIn), punch(emp.EMPNO, okOut), punch(emp.EMPNO, soon)] });

        const rec = await testPrisma.attendanceRecord.findFirst({ where: { employeeId: emp.EMPNO }, orderBy: { date: "desc" } });
        expect(rec?.punchOut?.getTime()).toBe(okOut.getTime());           // the future punch did not become punch-out
        expect(rec?.reviewReason ?? "").toContain("future-dated");
        expect(await testPrisma.biometricPunch.count({ where: { employeeId: emp.EMPNO } })).toBe(3); // all three stored
    });

    it("a historical day folds with no penalty (backfilled)", async () => {
        const emp = await makeEmployee();
        const old = (hh: number, mm: number) => {
            const d = new Date(); d.setDate(d.getDate() - 30); d.setHours(hh, mm, 0, 0); return d;
        };
        await ingestPunches({ deviceSerial: SN, events: [punch(emp.EMPNO, old(10, 45)), punch(emp.EMPNO, old(13, 0))] });
        const rec = await testPrisma.attendanceRecord.findFirst({ where: { employeeId: emp.EMPNO } });
        expect(rec?.backfilled).toBe(true);
        expect(rec?.isLate).toBe(false);   // 10:45 would normally be late
        expect(rec?.penalty).toBe("NONE");
    });

    it("reconcile after the employee is created resolves punches that arrived first", async () => {
        const EMPNO = testEmpno("BIO");
        // punches arrive before any Employee row exists
        const res1 = await ingestPunches({ deviceSerial: SN, events: [punch(EMPNO, at(13, 9, 20)), punch(EMPNO, at(13, 18, 30))] });
        expect(res1.unmapped).toBe(2);

        await testPrisma.employee.create({ data: { EMPNO, name: "Late Onboard", status: "ACTIVE" } });
        const rec = await reconcile({});
        expect(rec.reResolved).toBe(2);

        const row = await testPrisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: EMPNO, date: at(13, 0, 0) } } });
        expect(row?.punchIn?.getTime()).toBe(at(13, 9, 20).getTime());
    });
});
