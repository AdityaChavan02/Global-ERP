import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { generatedHolidaysForYear } from "../utils/holidayRules";

/**
 * Makes sure a year's fixed holidays (26 Jan, 1 May, 15 Aug) and Diwali are in
 * the holiday calendar. Runs once per year (remembered in policy config), so a
 * holiday HR later edits or deletes is never silently re-created.
 */
export async function ensureHolidaysForYear(year: number): Promise<void> {
    if ((await PolicyConfigService.get<boolean>("holiday.auto_add.enabled")) !== true) return;
    const seeded = (await PolicyConfigService.get<number[]>("holiday.auto_seeded_years")) ?? [];
    if (seeded.includes(year)) return;

    const diwaliDays = (await PolicyConfigService.get<number>("holiday.diwali_days")) ?? 4;
    const wanted = generatedHolidaysForYear(year, diwaliDays);

    await prisma.holiday.createMany({
        data: wanted.map((h) => ({
            // UTC midnight, the same as a holiday typed in by HR (`new Date("YYYY-MM-DD")`).
            // Local midnight would store the day before in UTC.
            date: new Date(Date.UTC(h.date.year, h.date.month - 1, h.date.day)),
            name: h.name,
            type: h.type,
            createdBy: "system:auto",
        })),
        skipDuplicates: true,
    });

    await PolicyConfigService.set("holiday.auto_seeded_years", [...seeded, year].sort(), { actorLabel: "system:auto" });
}
