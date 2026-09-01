import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

export const getAuditLogs = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const { employee, user, department, module, actionType, startDate, endDate } = req.query;
        
        let enforcedDepartment = department ? String(department) : undefined;
        
        // Enforce department isolation for non-admins
        if (req.user && req.user.department_id !== "dept-admin") {
            const userDept = await db.department.findUnique({
                where: { id: req.user.department_id }
            });
            if (userDept) {
                enforcedDepartment = userDept.name;
            }
        }
        
        const whereClause: any = {};
        
        if (employee) {
            whereClause.employeeName = { contains: String(employee), mode: 'insensitive' };
        }
        if (user) {
            // Can search by actor's employeeName
            whereClause.employeeName = { contains: String(user), mode: 'insensitive' };
        }
        if (enforcedDepartment) {
            whereClause.department = { equals: enforcedDepartment, mode: 'insensitive' };
        }
        if (module) {
            whereClause.moduleName = { equals: String(module), mode: 'insensitive' };
        }
        if (actionType) {
            whereClause.action = { contains: String(actionType), mode: 'insensitive' };
        }
        if (startDate || endDate) {
            whereClause.createdAt = {};
            if (startDate) {
                whereClause.createdAt.gte = new Date(String(startDate));
            }
            if (endDate) {
                const end = new Date(String(endDate));
                end.setHours(23, 59, 59, 999);
                whereClause.createdAt.lte = end;
            }
        }

        const logs = await db.auditLog.findMany({
            where: whereClause,
            orderBy: { createdAt: 'desc' },
            take: 500, // Limit to 500 for performance
        });
        
        return res.status(200).json(logs);
    } catch (error) {
        console.error("Error fetching audit logs:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const getEmployeeTimeline = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const { empId } = req.params;
        
        const logs = await db.auditLog.findMany({
            where: {
                recordId: String(empId),
            },
            orderBy: { createdAt: 'desc' },
        });

        return res.status(200).json(logs);
    } catch (error) {
        console.error("Error fetching employee timeline:", error);
        return res.status(500).json({ message: "Server error" });
    }
};
