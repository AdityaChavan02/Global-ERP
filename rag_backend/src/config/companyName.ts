import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "./defaultOrg";

/** The name printed on payslips, letters, forms and mails: the company name in Company Settings. A live binding. */
export let companyName = "Sukhakarta Engineering Cluster Pune";

export async function loadCompanyName(): Promise<string> {
    const org = await prisma.organization.findUnique({ where: { id: DEFAULT_ORG_ID }, select: { name: true } });
    if (org?.name?.trim()) companyName = org.name.trim();
    return companyName;
}
