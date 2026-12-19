import prisma, { hiddenEmpnos } from "../prisma/client";
import { PolicyConfigService } from "../services/policyConfig.service";

/**
 * Management do not punch in or out, so they are left out of Employee Master and every attendance view and sheet.
 * Who counts: a login with the management, director or CEO role, or anyone placed in the Management department or at a
 * senior grade (the same rule Employee Master already used for its senior group).
 */
export async function managementEmpnos(): Promise<string[]> {
    // Settings > "Show directors in lists" turns the hiding off.
    if (await PolicyConfigService.get<boolean>("hr.show_directors")) return hiddenEmpnos();
    const [users, people] = await Promise.all([
        prisma.user.findMany({ where: { OR: [{ role: { in: ["MANAGEMENT", "DIRECTOR"] } }, { is_ceo: true }] }, select: { employee_id: true } }),
        prisma.employee.findMany({ where: { OR: [{ grade: { contains: "senior", mode: "insensitive" } }, { department: "Management" }] }, select: { EMPNO: true } }),
    ]);
    return [...new Set([...users.map((u) => u.employee_id).filter((x): x is string => !!x), ...people.map((p) => p.EMPNO), ...(await hiddenEmpnos())])];
}
