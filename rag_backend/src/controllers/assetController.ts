

import { areaLevelFor } from "../utils/areaAccess";
import { protect } from "../prisma/fieldCrypto";
import { Request, Response } from "express";
import { PrismaClient, Prisma, AssetHealthStatus } from "@prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { HrmsRequest, isHrDepartmentUser, isAdminDepartmentUser } from "../middleware/rbac";
import {
  uploadAssetImage as uploadAssetImageToStorage,
  getSignedAssetUrl as getSignedAssetImageUrl,
} from "../config/assetStorage";
import {
  listMyAssets,
  reportAssetHealth,
  setAssetPhoto,
  getAssetRegister,
  getAssetDetail,
  AssetHealthError,
} from "../services/assetHealth.service";

const prisma = protect(new PrismaClient());
const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;

// GET ALL ASSET ASSIGNMENTS
export const getAllAssetAssignments = async (req: Request, res: Response) => {
  try {
    const { search, limit, offset } = req.query as { search?: string; limit?: string; offset?: string };

    const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
    const skip = Math.max(0, parseInt(offset || "0", 10));

    const where = search
      ? {
        OR: [
          { employeeId: { contains: search, mode: 'insensitive' as any } },
          { employeeName: { contains: search, mode: 'insensitive' as any } },
        ],
      }
      : undefined;

    const [total, assignments] = await Promise.all([
      prisma.assetAssignment.count({ where }),
      prisma.assetAssignment.findMany({ where, orderBy: { submittedAt: "desc" }, include: { itAssets: true }, skip, take }),
    ]);

    return res.status(200).json({
      success: true,
      data: assignments.map((assignment) => ({
        ...assignment,
        employeeId: assignment.employeeId,
        assets: assignment.itAssets || [],
      })),
      total,
    });
  } catch (error) {
    console.error("Error fetching asset assignments:", error);
    return res.status(500).json({ success: false, message: "We couldn't load asset assignments just now. Please try again in a moment." });
  }
};

// GET ALL VENDOR ASSET RECORDS
export const getAllVendorAssetRecords = async (req: Request, res: Response) => {
  try {
    const { search, limit, offset } = req.query as { search?: string; limit?: string; offset?: string };

    const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
    const skip = Math.max(0, parseInt(offset || "0", 10));

    const where = search
      ? {
        OR: [
          { vendorName: { contains: search, mode: 'insensitive' as any } },
          { vendorPhone: { contains: search, mode: 'insensitive' as any } },
        ],
      }
      : undefined;

    const [total, records] = await Promise.all([
      prisma.vendorAssetRecord.count({ where }),
      prisma.vendorAssetRecord.findMany({ where, orderBy: { submittedAt: "desc" }, include: { generalAssets: true }, skip, take }),
    ]);

    return res.status(200).json({
      success: true,
      data: records.map((record) => ({
        ...record,
        assets: record.generalAssets || [],
      })),
      total,
    });
  } catch (error) {
    console.error("Error fetching vendor asset records:", error);
    return res.status(500).json({ success: false, message: "We couldn't load vendor asset records just now. Please try again in a moment." });
  }
};

// GET VENDOR ASSET RECORD BY ID
export const getVendorAssetRecordById = async (req: Request, res: Response) => {
  try {
    const { recordId } = req.params as { recordId: string };
    const record = await prisma.vendorAssetRecord.findUnique({
      where: { id: recordId },
      include: { generalAssets: true },
    });

    if (!record) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor asset record. It may have been moved or removed." });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...record,
        assets: record.generalAssets || [],
      },
    });
  } catch (error) {
    console.error("Error fetching vendor asset record:", error);
    return res.status(500).json({ success: false, message: "We couldn't load vendor asset record just now. Please try again in a moment." });
  }
};

// GET ASSET ASSIGNMENT BY EMPLOYEE ID
export const getAssetAssignmentByEmployee = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params as { employeeId: string };
    const assignment = await prisma.assetAssignment.findUnique({
      where: { employeeId },
      include: { itAssets: true },
    });

    if (!assignment) {
      return res.status(404).json({ success: false, message: "We couldn't find asset assignment. It may have been moved or removed." });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...assignment,
        employeeId: assignment.employeeId,
        assets: assignment.itAssets || [],
      },
    });
  } catch (error) {
    console.error("Error fetching asset assignment:", error);
    return res.status(500).json({ success: false, message: "We couldn't load asset assignment just now. Please try again in a moment." });
  }
};

// CREATE OR UPDATE ASSET ASSIGNMENT
export const createOrUpdateAssetAssignment = async (req: Request, res: Response) => {
  try {
    // `add: true` gives one more asset and leaves what the person already has. Without it the list sent replaces theirs
    // (the older whole-form screen).
    const { employeeId, employeeName, employeeEmail, assets, status, add } = req.body;
    const assetList = Array.isArray(assets) ? assets : [];

    if (!employeeId || !employeeName || assetList.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please add required fields: employeeId, employeeName, assets to continue.",
      });
    }

    // Ensure referenced employee exists in Employee master table
    const employee = await prisma.employee.findUnique({ where: { EMPNO: employeeId } });
    if (!employee) {
      return res.status(400).json({ success: false, message: 'Employee number not found in master records.' });
    }

    const assignment = await prisma.assetAssignment.upsert({
      where: { employeeId },
      update: {
        employeeName,
        employeeEmail,
        status: status || "Active",
        itAssets: {
          ...(add === true ? {} : { deleteMany: {} }),
          create: assetList.map((asset: any) => ({
            assetName: asset.assetName || "",
            modelName: asset.modelName || "",
            serialNumber: asset.serialNumber || asset.modelName || "",
            assetId: asset.assetId || "",
            dateAssigned: asset.dateAssigned,
            dateExpires: asset.dateExpires,
            warrantyDate: asset.warrantyDate,
            description: asset.description,
            software: asset.software,
          })),
        },
      },
      create: {
        employeeId,
        employeeName,
        employeeEmail,
        status: status || "Active",
        itAssets: {
          create: assetList.map((asset: any) => ({
            assetName: asset.assetName || "",
            modelName: asset.modelName || "",
            serialNumber: asset.serialNumber || asset.modelName || "",
            assetId: asset.assetId || "",
            dateAssigned: asset.dateAssigned,
            dateExpires: asset.dateExpires,
            warrantyDate: asset.warrantyDate,
            description: asset.description,
            software: asset.software,
          })),
        },
      },
      include: { itAssets: true },
    });

    return res.status(201).json({
      success: true,
      data: {
        ...assignment,
        assets: assignment.itAssets || [],
      },
    });
  } catch (error) {
    console.error("Error creating/updating asset assignment:", error);
    return res.status(500).json({ success: false, message: "We couldn't create/update asset assignment." });
  }
};

// CREATE VENDOR ASSET RECORD
export const createVendorAssetRecord = async (req: Request, res: Response) => {
  try {
    const { vendorName, vendorPhone, vendorAddress, assets, status } = req.body;
    const assetList = Array.isArray(assets) ? assets : [];

    if (!vendorName || assetList.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please add required fields: vendorName, assets to continue.",
      });
    }

    const record = await prisma.vendorAssetRecord.create({
      data: {
        vendorName,
        vendorPhone,
        vendorAddress,
        status: status || "Active",
        generalAssets: {
          create: assetList.map((asset: any) => ({
            assetType: asset.assetType || "",
            assetName: asset.assetName || "",
            modelName: asset.modelName || "",
            serialNumber: asset.serialNumber || asset.modelName || "",
            assetId: asset.assetId || "",
            dateAssigned: asset.dateAssigned,
            dateExpires: asset.dateExpires,
            warrantyDate: asset.warrantyDate,
            maintenanceDate: asset.maintenanceDate,
            description: asset.description,
          })),
        },
      },
      include: { generalAssets: true },
    });

    return res.status(201).json({
      success: true,
      data: {
        ...record,
        assets: record.generalAssets || [],
      },
    });
  } catch (error) {
    console.error("Error creating vendor asset record:", error);
    return res.status(500).json({ success: false, message: "We couldn't create vendor asset record just now. Please try again." });
  }
};

// UPDATE ASSET ASSIGNMENT STATUS
export const updateAssetAssignmentStatus = async (req: Request, res: Response) => {
  try {
    const { assignmentId } = req.params as { assignmentId: string };
    const { status } = req.body;

    const updated = await prisma.assetAssignment.update({
      where: { id: assignmentId },
      data: { status },
      include: { itAssets: true },
    });

    return res.status(200).json({
      success: true,
      data: {
        ...updated,
        assets: updated.itAssets || [],
      },
    });
  } catch (error) {
    console.error("Error updating asset assignment status:", error);
    return res.status(500).json({ success: false, message: "We couldn't update asset assignment status just now. Please try again." });
  }
};

// DELETE ASSET ASSIGNMENT
export const deleteAssetAssignment = async (req: Request, res: Response) => {
  try {
    const { assignmentId } = req.params as { assignmentId: string };

    await prisma.assetAssignment.delete({
      where: { id: assignmentId },
    });

    return res.status(200).json({ success: true, message: "Asset assignment removed." });
  } catch (error) {
    console.error("Error deleting asset assignment:", error);
    return res.status(500).json({ success: false, message: "We couldn't remove asset assignment just now. Please try again." });
  }
};

// ─────────────────────────────────────────────────────────────────
// IT ASSET (LAPTOP & MOBILE) ISSUANCE FORM
// The {{ORGANIZATION_NAME}} issuance-and-liability form. One per employee, stored as
// AssetAssignment.issuanceForm JSON. HR department only (route guard).
// ─────────────────────────────────────────────────────────────────

/** GET /api/assets/issuance/:empNo */
export const getAssetIssuance = async (req: AuthRequest, res: Response) => {
  try {
    const empNo = String(req.params.empNo);
    const row = await db(req).assetAssignment.findUnique({ where: { employeeId: empNo } });
    return row
      ? res.status(200).json({ success: true, data: row })
      : res.status(404).json({ success: false, message: "No issuance record for this employee." });
  } catch (error) {
    console.error("Error fetching asset issuance:", error);
    return res.status(500).json({ success: false, message: "We couldn't load asset issuance just now. Please try again in a moment." });
  }
};

/** PUT /api/assets/issuance/:empNo  { employeeName?, employeeEmail?, status?, issuanceForm } */
export const upsertAssetIssuance = async (req: AuthRequest, res: Response) => {
  try {
    const empNo = String(req.params.empNo);
    const b = req.body ?? {};
    const employee = await db(req).employee.findUnique({ where: { EMPNO: empNo } });
    if (!employee) {
      return res.status(400).json({ success: false, message: "Employee number not found in master records." });
    }
    const row = await db(req).assetAssignment.upsert({
      where: { employeeId: empNo },
      update: {
        ...(b.employeeName ? { employeeName: b.employeeName } : {}),
        ...(b.employeeEmail !== undefined ? { employeeEmail: b.employeeEmail } : {}),
        ...(b.status ? { status: b.status } : {}),
        ...(b.issuanceForm !== undefined ? { issuanceForm: b.issuanceForm } : {}),
      },
      create: {
        employeeId: empNo,
        employeeName: b.employeeName || employee.name,
        employeeEmail: b.employeeEmail ?? null,
        status: b.status || "Active",
        issuanceForm: b.issuanceForm ?? undefined,
      },
    });
    return res.status(200).json({ success: true, data: row });
  } catch (error) {
    console.error("Error saving asset issuance:", error);
    return res.status(500).json({ success: false, message: "We couldn't save asset issuance just now. Please try again." });
  }
};

// F0.8: upload an asset photo / serial-plate image to the private assets
// bucket. Returns a storage path, not a public URL - callers must fetch a
// signed URL (getAssetImageUrl below) to view it. Linking the returned
// storagePath to an AssetAssignment / ITAssetDetail row is F8's job.
export const uploadAssetImage = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: "No file uploaded" });
    }
    const folder = (req.body.folder as string) || "misc";
    const result = await uploadAssetImageToStorage(req.file.buffer, req.file.originalname, req.file.mimetype, folder);
    return res.status(200).json({ success: true, ...result });
  } catch (error: any) {
    console.error("Error uploading asset image:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** A claim's receipt: the person who claimed, whoever is approving it, and whoever works payroll. */
async function mayOpenReceipt(req: AuthRequest, path: string): Promise<boolean> {
  const file = await prisma.reimbursementFile.findFirst({ where: { url: path }, select: { reimbursement: { select: { employeeId: true, approverEmpno: true } } } });
  if (!file) return false;
  const me = String(req.user?.employee_id ?? "");
  return file.reimbursement.employeeId === me || file.reimbursement.approverEmpno === me || !!(await areaLevelFor(req as never, "payroll"));
}

export const getAssetImageUrl = async (req: AuthRequest, res: Response) => {
  try {
    const path = req.query.path as string;
    if (!path) {
      return res.status(400).json({ success: false, error: "path is required" });
    }
    const expiresIn = req.query.expiresIn ? Number(req.query.expiresIn) : 600;
    // HR and administrators see any asset photo; anyone else only photos of the equipment issued to them.
    if (!isHrDepartmentUser(req) && !isAdminDepartmentUser(req) && !(await mayOpenReceipt(req, path))) {
      const mine = await prisma.iTAssetDetail.findFirst({
        where: { OR: [{ photoUrl: path }, { serialPlateUrl: path }], assetAssignment: { employeeId: String(req.user?.employee_id ?? "") } },
        select: { id: true },
      });
      if (!mine) return res.status(403).json({ success: false, error: "You do not have access to this file." });
    }
    const signedUrl = await getSignedAssetImageUrl(path, expiresIn);
    return res.status(200).json({ success: true, signedUrl });
  } catch (error: any) {
    console.error("Error signing asset image URL:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

// -----------------------------------------------------------------
// F8: IT Asset Issuance - self-service health reporting + HR register
// -----------------------------------------------------------------

function isValidHealthStatus(value: unknown): value is AssetHealthStatus {
  return typeof value === "string" && value in AssetHealthStatus;
}

/** GET /api/assets/my-assets - the employee's own assigned assets. */
export const listMyAssetsController = async (req: HrmsRequest, res: Response) => {
  if (!req.employee?.EMPNO) {
    return res.status(200).json({ success: true, data: [] });
  }
  const assets = await listMyAssets(req.employee.EMPNO);
  return res.status(200).json({ success: true, data: assets });
};

/** PATCH /api/assets/detail/:id/health - the asset's holder reports its
 * health themselves, not HR. */
export const reportAssetHealthController = async (req: HrmsRequest, res: Response) => {
  try {
    if (!req.employee?.EMPNO) {
      return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const { healthStatus, healthReason, healthNote } = req.body as { healthStatus?: string; healthReason?: string; healthNote?: string };
    if (!isValidHealthStatus(healthStatus)) {
      return res.status(400).json({ success: false, message: "Please add a valid healthStatus." });
    }
    const updated = await reportAssetHealth({
      assetDetailId: req.params.id as string,
      employeeId: req.employee.EMPNO,
      healthStatus,
      healthReason,
      healthNote,
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof AssetHealthError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error("Report asset health error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

/** POST /api/assets/detail/:id/photo - photo of the unit or its serial
 * plate, stored in the F0.8 private assets bucket (folder param picks
 * which). */
export const uploadAssetDetailPhoto = async (req: HrmsRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded." });
    }
    const existing = await getAssetDetail(req.params.id as string);
    if (!existing) {
      return res.status(404).json({ success: false, message: "We couldn't find asset. It may have been moved or removed." });
    }
    const isOwner = existing.assetAssignment.employeeId === req.employee?.EMPNO;
    if (!isOwner && !isHrDepartmentUser(req) && !isAdminDepartmentUser(req)) {
      return res.status(403).json({ success: false, message: "You do not have access to this asset." });
    }
    const field = req.body.field === "serialPlateUrl" ? "serialPlateUrl" : "photoUrl";
    const result = await uploadAssetImageToStorage(req.file.buffer, req.file.originalname, req.file.mimetype, "hrms/it-assets");
    const updated = await setAssetPhoto(req.params.id as string, field, result.storagePath);
    return res.status(200).json({ success: true, data: updated, storagePath: result.storagePath });
  } catch (error: any) {
    console.error("Upload asset detail photo error:", error);
    return res.status(500).json({ success: false, message: error.message ?? "Internal server error." });
  }
};

/** GET /api/assets/register - HR only: every issued asset, to whom, when,
 * status. */
export const getAssetRegisterController = async (_req: HrmsRequest, res: Response) => {
  const register = await getAssetRegister();
  return res.status(200).json({ success: true, data: register });
};

/** GET /api/assets/detail/:id - full detail for the register's drawer:
 * make/model/serial/photo plus the employee + asset fields. */
export const getAssetDetailController = async (req: HrmsRequest, res: Response) => {
  const detail = await getAssetDetail(req.params.id as string);
  if (!detail) {
    return res.status(404).json({ success: false, message: "We couldn't find asset. It may have been moved or removed." });
  }
  const isOwner = detail.assetAssignment.employeeId === req.employee?.EMPNO;
  if (!isOwner && !isHrDepartmentUser(req) && !isAdminDepartmentUser(req) && !(await areaLevelFor(req, "onboarding")) && !(await areaLevelFor(req, "payroll"))) {
    return res.status(403).json({ success: false, message: "You do not have access to this asset." });
  }
  return res.status(200).json({ success: true, data: detail });
};
