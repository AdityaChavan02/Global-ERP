import { describe, it, expect, afterAll } from "vitest";
import {
    listMyAssets,
    reportAssetHealth,
    setAssetPhoto,
    getAssetRegister,
    getAssetDetail,
    AssetHealthError,
} from "../../src/services/assetHealth.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployeeWithAsset(assetName = "Dell Latitude 5420") {
    const empno = testEmpno("AST");
    const emp = await testPrisma.employee.create({ data: { EMPNO: empno, name: "Asset Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
    const assignment = await testPrisma.assetAssignment.create({
        data: {
            employeeId: emp.EMPNO,
            employeeName: emp.name,
            itAssets: { create: [{ assetName, modelName: "Latitude 5420", assetId: `TEST-ASSET-${Date.now()}`, serialNumber: "SN12345" }] },
        },
        include: { itAssets: true },
    });
    return { emp, assignment, asset: assignment.itAssets[0] };
}

describe("IT Asset Issuance - self-service health (F8)", () => {
    afterAll(async () => {
        await testPrisma.iTAssetDetail.deleteMany({ where: { assetAssignment: { employeeId: { startsWith: "TEST-" } } } });
        await testPrisma.assetAssignment.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-AST");
        await testPrisma.$disconnect();
    });

    it("lists only the requesting employee's own assets", async () => {
        const { emp, asset } = await makeEmployeeWithAsset();
        const { emp: other } = await makeEmployeeWithAsset("Other Laptop");

        const mine = await listMyAssets(emp.EMPNO);
        expect(mine).toHaveLength(1);
        expect(mine[0].id).toBe(asset.id);

        const theirs = await listMyAssets(other.EMPNO);
        expect(theirs.every((a) => a.id !== asset.id)).toBe(true);
    });

    it("rejects reporting health for an asset that isn't yours", async () => {
        const { asset } = await makeEmployeeWithAsset();
        const { emp: stranger } = await makeEmployeeWithAsset("Stranger's Laptop");

        await expect(
            reportAssetHealth({ assetDetailId: asset.id, employeeId: stranger.EMPNO, healthStatus: "DAMAGED", healthReason: "Dropped it." })
        ).rejects.toThrow(AssetHealthError);
    });

    it("requires a reason for anything other than WORKING_FINE", async () => {
        const { emp, asset } = await makeEmployeeWithAsset();
        await expect(
            reportAssetHealth({ assetDetailId: asset.id, employeeId: emp.EMPNO, healthStatus: "NEEDS_SERVICE" })
        ).rejects.toThrow(/reason is required/i);
    });

    it("records a health report and notifies Admin-department users", async () => {
        const { emp, asset } = await makeEmployeeWithAsset();
        const admin = await testPrisma.employee.create({ data: { EMPNO: testEmpno("ASTADMIN"), name: "Admin User", presentEmail: `admin-${Date.now()}@example.test`, status: "ACTIVE" } });
        const { Role } = await import("@prisma/client");
        await testPrisma.user.create({
            data: { email: `${admin.EMPNO.toLowerCase()}@example.test`, username: "Admin User", password_hash: "x", employee_id: admin.EMPNO, role: Role.ADMIN, department_id: "dept-admin" },
        });

        const updated = await reportAssetHealth({ assetDetailId: asset.id, employeeId: emp.EMPNO, healthStatus: "DAMAGED", healthReason: "Screen cracked.", healthNote: "Happened during travel." });
        expect(updated.healthStatus).toBe("DAMAGED");
        expect(updated.healthReason).toBe("Screen cracked.");

        const notification = await testPrisma.notification.findFirst({ where: { recipientEmployeeId: admin.EMPNO, type: "asset_health_reported", relatedEntityId: asset.id } });
        expect(notification).not.toBeNull();

        await testPrisma.user.deleteMany({ where: { employee_id: admin.EMPNO } });
        await cleanupTestEmployees("TEST-ASTADMIN");
    });

    it("does not notify anyone when the report is WORKING_FINE", async () => {
        const { emp, asset } = await makeEmployeeWithAsset();
        await reportAssetHealth({ assetDetailId: asset.id, employeeId: emp.EMPNO, healthStatus: "WORKING_FINE" });
        const notifications = await testPrisma.notification.findMany({ where: { type: "asset_health_reported", relatedEntityId: asset.id } });
        expect(notifications).toHaveLength(0);
    });

    it("setAssetPhoto stores the given field's storage path", async () => {
        const { asset } = await makeEmployeeWithAsset();
        const updated = await setAssetPhoto(asset.id, "photoUrl", "hrms/it-assets/photo.jpg");
        expect(updated.photoUrl).toBe("hrms/it-assets/photo.jpg");
        expect(updated.serialPlateUrl).toBeNull();
    });

    it("getAssetRegister and getAssetDetail include the owning employee", async () => {
        const { emp, asset } = await makeEmployeeWithAsset("Register Test Laptop");

        const register = await getAssetRegister();
        const row = register.find((r) => r.id === asset.id);
        expect(row).toBeDefined();
        expect(row!.assetAssignment.employeeId).toBe(emp.EMPNO);

        const detail = await getAssetDetail(asset.id);
        expect(detail?.assetAssignment.employee.name).toBe(emp.name);
    });
});
