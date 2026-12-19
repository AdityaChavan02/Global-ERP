import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { ensureHolidaysForYear } from "../services/holiday.service";

// GET /api/holidays?year=2026 - any authenticated employee. Defaults to
// the current year if not given (F3.6's calendar widget only ever asks
// for "this year").
export const listHolidays = async (req: AuthRequest, res: Response) => {
  try {
    const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
    // Fixed holidays and Diwali for this year appear on their own - nobody has to type them in.
    await ensureHolidaysForYear(year);
    const holidays = await prisma.holiday.findMany({
      where: { date: { gte: new Date(year, 0, 1), lt: new Date(year + 1, 0, 1) } },
      orderBy: { date: "asc" },
    });
    return res.status(200).json({ success: true, data: holidays });
  } catch (error: any) {
    console.error("Error listing holidays:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't list holidays." });
  }
};

// POST /api/holidays - HR only (route-level requireHrDepartment).
export const createHoliday = async (req: AuthRequest, res: Response) => {
  try {
    const { date, name, type } = req.body as { date?: string; name?: string; type?: string };
    if (!date || !name || !type) {
      return res.status(400).json({ success: false, message: "date, name, and type are required." });
    }
    if (!["GOVT", "OPTIONAL", "COMPANY"].includes(type)) {
      return res.status(400).json({ success: false, message: "type must be GOVT, OPTIONAL, or COMPANY." });
    }
    const holiday = await prisma.holiday.create({
      data: {
        date: new Date(date),
        name: name.trim(),
        type: type as "GOVT" | "OPTIONAL" | "COMPANY",
        createdBy: req.user?.email ?? req.user?.empno ?? null,
      },
    });
    return res.status(201).json({ success: true, data: holiday });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({ success: false, message: "A holiday with this date and name already exists." });
    }
    console.error("Error creating holiday:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't create holiday just now. Please try again." });
  }
};

// DELETE /api/holidays/:id - HR only.
export const deleteHoliday = async (req: AuthRequest, res: Response) => {
  try {
    await prisma.holiday.delete({ where: { id: req.params.id as string } });
    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error("Error deleting holiday:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to delete holiday" });
  }
};
