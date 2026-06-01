// Asset controller stub - disabled pending further development
export {};

import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// GET ALL ASSET ASSIGNMENTS
export const getAllAssetAssignments = async (req: Request, res: Response) => {
  try {
    const assignments = await prisma.assetAssignment.findMany({
      include: {
        assets: true,
      },
      orderBy: { submittedAt: "desc" },
    });
    return res.status(200).json({ success: true, data: assignments });
  } catch (error) {
    console.error("Error fetching asset assignments:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch asset assignments" });
  }
};

// GET ASSET ASSIGNMENT BY EMPLOYEE ID
export const getAssetAssignmentByEmployee = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params as { employeeId: string };
    const assignment = await prisma.assetAssignment.findFirst({
      where: { employeeId },
      include: { assets: true },
    });
    return assignment
      ? res.status(200).json({ success: true, data: assignment })
      : res.status(404).json({ success: false, message: "Asset assignment not found" });
  } catch (error) {
    console.error("Error fetching asset assignment:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch asset assignment" });
  }
};

// CREATE OR UPDATE ASSET ASSIGNMENT
export const createOrUpdateAssetAssignment = async (req: Request, res: Response) => {
  try {
    const { employeeId, employeeName, employeeEmail, assets, status } = req.body;

    if (!employeeId || !employeeName || !assets || assets.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: employeeId, employeeName, assets",
      });
    }

    // Check if assignment exists
    const existing = await prisma.assetAssignment.findFirst({
      where: { employeeId },
    });

    let assignment;
    if (existing) {
      // Update existing assignment
      assignment = await prisma.assetAssignment.update({
        where: { id: existing.id },
        data: {
          employeeName,
          employeeEmail,
          status: status || "Active",
          // Delete old assets and create new ones
          assets: {
            deleteMany: {},
            create: assets.map((asset: any) => ({
              assetId: asset.assetId,
              assetName: asset.assetName,
              assetType: asset.assetType,
              serialNumber: asset.serialNumber,
              dateAssigned: new Date(asset.dateAssigned),
              dateExpires: asset.dateExpires ? new Date(asset.dateExpires) : null,
              description: asset.description,
              condition: asset.condition,
              notes: asset.notes,
            })),
          },
        },
        include: { assets: true },
      });
    } else {
      // Create new assignment
      assignment = await prisma.assetAssignment.create({
        data: {
          employeeId,
          employeeName,
          employeeEmail,
          status: status || "Active",
          assets: {
            create: assets.map((asset: any) => ({
              assetId: asset.assetId,
              assetName: asset.assetName,
              assetType: asset.assetType,
              serialNumber: asset.serialNumber,
              dateAssigned: new Date(asset.dateAssigned),
              dateExpires: asset.dateExpires ? new Date(asset.dateExpires) : null,
              description: asset.description,
              condition: asset.condition,
              notes: asset.notes,
            })),
          },
        },
        include: { assets: true },
      });
    }

    return res.status(201).json({ success: true, data: assignment });
  } catch (error) {
    console.error("Error creating/updating asset assignment:", error);
    return res.status(500).json({ success: false, message: "Failed to create/update asset assignment" });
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
      include: { assets: true },
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating asset assignment status:", error);
    return res.status(500).json({ success: false, message: "Failed to update asset assignment status" });
  }
};

// DELETE ASSET ASSIGNMENT
export const deleteAssetAssignment = async (req: Request, res: Response) => {
  try {
    const { assignmentId } = req.params as { assignmentId: string };

    await prisma.assetAssignment.delete({
      where: { id: assignmentId },
    });

    return res.status(200).json({ success: true, message: "Asset assignment deleted successfully" });
  } catch (error) {
    console.error("Error deleting asset assignment:", error);
    return res.status(500).json({ success: false, message: "Failed to delete asset assignment" });
  }
};

// ADD ASSET TO ASSIGNMENT
export const addAssetToAssignment = async (req: Request, res: Response) => {
  try {
    const { assignmentId } = req.params as { assignmentId: string };
    const { assetId, assetName, assetType, serialNumber, dateAssigned, dateExpires, description, condition, notes } = req.body;

    const asset = await prisma.assetDetail.create({
      data: {
        assignmentId,
        assetId,
        assetName,
        assetType,
        serialNumber,
        dateAssigned: new Date(dateAssigned),
        dateExpires: dateExpires ? new Date(dateExpires) : null,
        description,
        condition,
        notes,
      },
    });

    return res.status(201).json({ success: true, data: asset });
  } catch (error) {
    console.error("Error adding asset to assignment:", error);
    return res.status(500).json({ success: false, message: "Failed to add asset to assignment" });
  }
};

// REMOVE ASSET FROM ASSIGNMENT
export const removeAssetFromAssignment = async (req: Request, res: Response) => {
  try {
    const { assetDetailId } = req.params as { assetDetailId: string };

    await prisma.assetDetail.delete({
      where: { id: assetDetailId },
    });

    return res.status(200).json({ success: true, message: "Asset removed successfully" });
  } catch (error) {
    console.error("Error removing asset:", error);
    return res.status(500).json({ success: false, message: "Failed to remove asset" });
  }
};

// UPDATE ASSET DETAILS
export const updateAssetDetails = async (req: Request, res: Response) => {
  try {
    const { assetDetailId } = req.params as { assetDetailId: string };
    const { assetName, assetType, serialNumber, dateAssigned, dateExpires, description, condition, notes } = req.body;

    const updated = await prisma.assetDetail.update({
      where: { id: assetDetailId },
      data: {
        assetName,
        assetType,
        serialNumber,
        dateAssigned: dateAssigned ? new Date(dateAssigned) : undefined,
        dateExpires: dateExpires ? new Date(dateExpires) : null,
        description,
        condition,
        notes,
      },
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating asset details:", error);
    return res.status(500).json({ success: false, message: "Failed to update asset details" });
  }
};
