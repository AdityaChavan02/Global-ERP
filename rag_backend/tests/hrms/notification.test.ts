import { describe, it, expect, afterAll } from "vitest";
import { NotificationService } from "../../src/services/notification.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee() {
    const empno = testEmpno("NOTIF");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Notif Test", presentEmail: `${empno}@example.test` } });
}

describe("Notification Engine core (HRMS spec Section 4)", () => {
    afterAll(async () => {
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("send() is idempotent on retry: same recipient + dedupeKey never double-sends", async () => {
        const emp = await makeEmployee();
        const dedupeKey = "birthday:2026:test";

        const first = await NotificationService.send({
            recipientEmployeeId: emp.EMPNO,
            type: "birthday",
            title: "Happy Birthday!",
            body: "Enjoy your day.",
            dedupeKey,
        });
        expect(first).not.toBeNull();

        // Simulate the scheduled job retrying (e.g. after a transient error).
        const second = await NotificationService.send({
            recipientEmployeeId: emp.EMPNO,
            type: "birthday",
            title: "Happy Birthday!",
            body: "Enjoy your day.",
            dedupeKey,
        });
        expect(second).toBeNull();

        const rows = await testPrisma.notification.findMany({ where: { recipientEmployeeId: emp.EMPNO, dedupeKey } });
        expect(rows.length).toBe(1);
    });

    it("a different dedupeKey for the same recipient creates a second, distinct notification", async () => {
        const emp = await makeEmployee();
        await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "birthday", title: "A", body: "A", dedupeKey: "k1" });
        await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "birthday", title: "B", body: "B", dedupeKey: "k2" });
        const rows = await testPrisma.notification.findMany({ where: { recipientEmployeeId: emp.EMPNO } });
        expect(rows.length).toBe(2);
    });

    it("listForEmployee sorts action-required items first, then most recent", async () => {
        const emp = await makeEmployee();
        await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "info", title: "Info", body: "x", dedupeKey: "i1" });
        await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "action", title: "Action needed", body: "x", dedupeKey: "a1", requiresAction: true });

        const list = await NotificationService.listForEmployee(emp.EMPNO);
        expect(list[0].requiresAction).toBe(true);
    });

    it("markRead is scoped to the notification's own recipient (cannot mark someone else's notification read)", async () => {
        const emp = await makeEmployee();
        const other = await makeEmployee();
        const notif = await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "info", title: "x", body: "x", dedupeKey: "own1" });

        const wrongOwnerResult = await NotificationService.markRead(notif!.id, other.EMPNO);
        expect(wrongOwnerResult).toBe(false);

        const stillUnread = await testPrisma.notification.findUnique({ where: { id: notif!.id } });
        expect(stillUnread?.readAt).toBeNull();

        const correctOwnerResult = await NotificationService.markRead(notif!.id, emp.EMPNO);
        expect(correctOwnerResult).toBe(true);

        const nowRead = await testPrisma.notification.findUnique({ where: { id: notif!.id } });
        expect(nowRead?.readAt).not.toBeNull();
    });

    it("unreadCount reflects only unread notifications for that employee", async () => {
        const emp = await makeEmployee();
        const n1 = await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "info", title: "x", body: "x", dedupeKey: "u1" });
        await NotificationService.send({ recipientEmployeeId: emp.EMPNO, type: "info", title: "x", body: "x", dedupeKey: "u2" });
        await NotificationService.markRead(n1!.id, emp.EMPNO);
        expect(await NotificationService.unreadCount(emp.EMPNO)).toBe(1);
    });
});
