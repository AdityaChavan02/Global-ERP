import { Request, Response } from "express";
import prisma from "../prisma/client";

// Initial seed claims if table is empty
const initialSeedClaims = [
  {
    employeeCode: "E001",
    employeeName: "Aditya Sharma",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Sales",
    expenseDate: "2026-07-05",
    expenseType: "Airfare",
    fromLocation: "Delhi",
    toLocation: "Mumbai",
    purpose: "Client review meeting",
    expenseAmount: 8500.0,
    clientBillable: "Yes",
    status: "Approved",
  },
  {
    employeeCode: "E002",
    employeeName: "Priya Menon",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Engineering",
    expenseDate: "2026-07-08",
    expenseType: "Hotel",
    fromLocation: "Mumbai",
    toLocation: "Mumbai",
    purpose: "Onsite client workshop",
    expenseAmount: 6200.0,
    clientBillable: "Yes",
    status: "Approved",
  },
  {
    employeeCode: "E005",
    employeeName: "Karan Patel",
    projectCode: "PRJ-002",
    projectName: "Client Beta Rollout",
    department: "Operations",
    expenseDate: "2026-07-10",
    expenseType: "Taxi/Cab",
    fromLocation: "Pune",
    toLocation: "Pune",
    purpose: "Site visit",
    expenseAmount: 450.0,
    clientBillable: "No",
    status: "Approved",
  },
  {
    employeeCode: "E004",
    employeeName: "Sana Khan",
    projectCode: "PRJ-002",
    projectName: "Client Beta Rollout",
    department: "Finance",
    expenseDate: "2026-07-12",
    expenseType: "Meals",
    fromLocation: "Bangalore",
    toLocation: "Bangalore",
    purpose: "Client workshop",
    expenseAmount: 1500.0,
    clientBillable: "Yes",
    status: "Pending",
  },
  {
    employeeCode: "E006",
    employeeName: "Neha Iyer",
    projectCode: "PRJ-003",
    projectName: "Internal Ops",
    department: "HR",
    expenseDate: "2026-06-28",
    expenseType: "Train",
    fromLocation: "Delhi",
    toLocation: "Jaipur",
    purpose: "Internal audit visit",
    expenseAmount: 900.0,
    clientBillable: "No",
    status: "Approved",
  },
  {
    employeeCode: "E003",
    employeeName: "Rahul Verma",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Marketing",
    expenseDate: "2026-07-14",
    expenseType: "Visa",
    fromLocation: "Mumbai",
    toLocation: "Singapore",
    purpose: "Client site visit - overseas",
    expenseAmount: 120.0,
    clientBillable: "Yes",
    status: "Policy Flag",
  },
];

// Helper to seed database table if empty
async function ensureSeedData() {
  try {
    const count: any = await prisma.$queryRaw`SELECT COUNT(*) FROM "travel_claims"`;
    const num = Number(count[0]?.count || 0);
    if (num === 0) {
      console.log("[FinanceController] Seeding initial travel claims data...");
      for (const item of initialSeedClaims) {
        await prisma.$executeRaw`
          INSERT INTO "travel_claims" (id, employee_code, employee_name, project_code, project_name, department, expense_date, expense_type, from_location, to_location, purpose, expense_amount, client_billable, status, created_at, updated_at)
          VALUES (gen_random_uuid(), ${item.employeeCode}, ${item.employeeName}, ${item.projectCode}, ${item.projectName}, ${item.department}, ${item.expenseDate}, ${item.expenseType}, ${item.fromLocation}, ${item.toLocation}, ${item.purpose}, ${item.expenseAmount}, ${item.clientBillable}, ${item.status}, NOW(), NOW())
        `;
      }
    }
  } catch (err) {
    console.error("[FinanceController] Error seeding travel claims:", err);
  }
}

/**
 * GET /api/finance/travel-claims
 * Returns all travel claims from database
 */
export const getTravelClaims = async (req: Request, res: Response) => {
  try {
    await ensureSeedData();

    const claims: any[] = await prisma.$queryRaw`
      SELECT id, employee_code AS "employeeCode", employee_name AS "employeeName",
             project_code AS "projectCode", project_name AS "projectName",
             department, expense_date AS "expenseDate", expense_type AS "expenseType",
             from_location AS "fromLocation", to_location AS "toLocation",
             purpose, expense_amount AS "expenseAmount", client_billable AS "clientBillable",
             status, added_by_role AS "addedByRole", created_at AS "createdAt"
      FROM "travel_claims"
      ORDER BY created_at DESC
    `;

    return res.status(200).json({
      success: true,
      claims,
    });
  } catch (error: any) {
    console.error("[FinanceController] Error fetching travel claims:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't load travel claims just now. Please try again in a moment." });
  }
};

/**
 * POST /api/finance/travel-claims
 * Creates a new travel claim in database
 */
export const createTravelClaim = async (req: Request, res: Response) => {
  try {
    const {
      employeeCode,
      employeeName,
      projectCode,
      projectName,
      department,
      expenseDate,
      expenseType,
      fromLocation,
      toLocation,
      purpose,
      expenseAmount,
      clientBillable,
      status,
      addedByRole,
    } = req.body;

    if (!employeeName || !expenseAmount) {
      return res.status(400).json({ success: false, message: "Please add employee name and expense amount." });
    }

    // Try to add column if it doesn't exist yet (safe migration)
    try {
      await prisma.$executeRaw`ALTER TABLE "travel_claims" ADD COLUMN added_by_role VARCHAR(50) DEFAULT 'Admin';`;
    } catch (e) {
      // Column likely already exists, ignore
    }

    const inserted: any[] = await prisma.$queryRaw`
      INSERT INTO "travel_claims" (
        id, employee_code, employee_name, project_code, project_name, department,
        expense_date, expense_type, from_location, to_location, purpose, expense_amount,
        client_billable, status, added_by_role, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), ${employeeCode || 'E000'}, ${employeeName}, ${projectCode || 'PRJ-001'},
        ${projectName || 'General'}, ${department || 'Sales'}, ${expenseDate || new Date().toISOString().split('T')[0]},
        ${expenseType || 'Airfare'}, ${fromLocation || ''}, ${toLocation || ''}, ${purpose || ''},
        ${Number(expenseAmount)}, ${clientBillable || 'Yes'}, ${status || 'Approved'}, ${addedByRole || 'Admin'}, NOW(), NOW()
      )
      RETURNING id, employee_code AS "employeeCode", employee_name AS "employeeName",
                project_code AS "projectCode", project_name AS "projectName",
                department, expense_date AS "expenseDate", expense_type AS "expenseType",
                from_location AS "fromLocation", to_location AS "toLocation",
                purpose, expense_amount AS "expenseAmount", client_billable AS "clientBillable", status, added_by_role AS "addedByRole"
    `;

    return res.status(201).json({
      success: true,
      message: "Travel claim created successfully",
      claim: inserted[0],
    });
  } catch (error: any) {
    console.error("[FinanceController] Error creating travel claim:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't create travel claim just now. Please try again." });
  }
};

/**
 * DELETE /api/finance/travel-claims/:id
 * Deletes a travel claim from database
 */
export const deleteTravelClaim = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.$executeRaw`DELETE FROM "travel_claims" WHERE id = ${id}`;

    return res.status(200).json({
      success: true,
      message: "Travel claim removed.",
    });
  } catch (error: any) {
    console.error("[FinanceController] Error deleting travel claim:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't remove travel claim just now. Please try again." });
  }
};

/**
 * GET /api/finance/master-employees
 * Returns master employee directory list from Employee table
 */
export const getMasterEmployees = async (req: Request, res: Response) => {
  try {
    const employees = await prisma.employee.findMany({
      select: {
        EMPNO: true,
        name: true,
        department: true,
        designation: true,
        presentEmail: true,
      },
      orderBy: { name: "asc" },
    });

    return res.status(200).json({
      success: true,
      employees: employees.map((e) => ({
        employeeCode: e.EMPNO,
        employeeName: e.name,
        department: e.department || "General",
        designation: e.designation || "Staff",
        email: e.presentEmail || "",
      })),
    });
  } catch (error: any) {
    console.error("[FinanceController] Error fetching master employees:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't load master employees just now. Please try again in a moment." });
  }
};
