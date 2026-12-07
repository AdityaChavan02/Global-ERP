import { Prisma } from "@prisma/client";

/**
 * Who the numbers are about. Senior management is not measured anywhere in the analytics: only the real departments, and
 * only people still with the company (an exited person drops out, and counts again if they come back).
 */
export const notManagement: Prisma.EmployeeWhereInput[] = [
    { OR: [{ department: null }, { department: { not: "Management", mode: "insensitive" } }] },
    { OR: [{ grade: null }, { grade: { not: "Senior Management", mode: "insensitive" } }] },
];

/** Current staff in the real departments, for Prisma queries. */
export const measuredStaff: Prisma.EmployeeWhereInput = { deletedAt: null, status: { not: "EXITED" }, AND: notManagement };

/** The same rule for raw SQL where the employee table is aliased `e`. */
export const measuredStaffSql = Prisma.sql`e."deletedAt" is null and e.status::text <> 'EXITED' and coalesce(e.department,'') not ilike 'management' and coalesce(e.grade,'') not ilike 'senior management'`;
