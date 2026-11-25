import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { NotificationService } from "../services/notification.service";
import { usersHolding } from "../utils/areaAccess";

/**
 * F10 events feed: on the day, every colleague gets a notification for a
 * teammate's birthday or work anniversary; the reporting manager and HR are
 * also nudged a few days ahead (policy_config `notification.birthday.lead_days`
 * / `notification.anniversary.lead_days`) so they can plan.
 *
 * Events are derived from `Employee.dateOfBirth` / `Employee.dateOfJoining`,
 * not stored. Marriage anniversaries are out of scope - there is no marriage
 * date on the employee record. Anniversaries fire from year 1; multiples of
 * five are called out as milestones.
 */

type MonthDay = { m: number; d: number };

/** dateOfBirth is a free-text string; accept ISO (YYYY-MM-DD…) and the
 * Indian DD-MM-YYYY / DD/MM/YYYY forms. Returns null on anything else. */
function monthDayFromString(s: string | null | undefined): MonthDay | null {
    if (!s) return null;
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) return { m: Number(iso[2]), d: Number(iso[3]) };
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) return { m: Number(dmy[2]), d: Number(dmy[1]) };
    return null;
}

function monthDayFromDate(dt: Date | null | undefined): MonthDay | null {
    if (!dt) return null;
    return { m: dt.getMonth() + 1, d: dt.getDate() };
}

/** Whole years between an anchor month/day/year and `on`, calendar-style. */
function yearsSince(anchorYear: number, md: MonthDay, on: Date): number {
    let years = on.getFullYear() - anchorYear;
    const beforeAnniversary =
        on.getMonth() + 1 < md.m || (on.getMonth() + 1 === md.m && on.getDate() < md.d);
    if (beforeAnniversary) years -= 1;
    return years;
}

/** The month/day `offset` days from `base` (offset 0 = today). */
function shiftedMonthDay(base: Date, offset: number): MonthDay {
    const d = new Date(base);
    d.setDate(d.getDate() + offset);
    return { m: d.getMonth() + 1, d: d.getDate() };
}

const sameMonthDay = (a: MonthDay, b: MonthDay) => a.m === b.m && a.d === b.d;

export function registerCelebrationsJob() {
    registerDailyJob({
        name: "birthday-and-anniversary-feed",
        run: async () => {
            const [birthdayLead, anniversaryLead, birthdayOn, birthdayEveryone, anniversaryOn] = await Promise.all([
                PolicyConfigService.get<number[]>("notification.birthday.lead_days"),
                PolicyConfigService.get<number[]>("notification.anniversary.lead_days"),
                PolicyConfigService.get<boolean>("notification.birthday.enabled"),
                PolicyConfigService.get<boolean>("notification.birthday.notify_everyone"),
                PolicyConfigService.get<boolean>("notification.anniversary.enabled"),
            ]);

            const employees = await prisma.employee.findMany({
                where: {
                    status: "ACTIVE",
                    OR: [{ dateOfBirth: { not: null } }, { dateOfJoining: { not: null } }],
                },
                select: {
                    EMPNO: true,
                    name: true,
                    department: true,
                    dateOfBirth: true,
                    dateOfJoining: true,
                    reportingManagerId: true,
                    contractorId: true,
                    employmentType: true,
                },
            });
            if (employees.length === 0) return;

            const activeByDept = new Map<string, string[]>();
            for (const e of employees) {
                const key = e.department ?? "";
                if (!activeByDept.has(key)) activeByDept.set(key, []);
                activeByDept.get(key)!.push(e.EMPNO);
            }

            const hrUsers = await usersHolding("employees", "edit");
            const hrEmpnos = Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter(Boolean) as string[];

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const year = today.getFullYear();
            const todayMd = shiftedMonthDay(today, 0);

            const send = (recipientEmployeeId: string, input: Omit<Parameters<typeof NotificationService.send>[0], "recipientEmployeeId">) =>
                NotificationService.send({ recipientEmployeeId, ...input });

            const everyone = employees.map((e) => e.EMPNO);
            for (const emp of employees) {
                // Birthdays are celebrated for people on the company payroll (not contract workers).
                const onCompanyPayroll = !emp.contractorId && emp.employmentType !== "CONTRACTOR_LABOR";
                const teammates = (birthdayEveryone !== false ? everyone : (activeByDept.get(emp.department ?? "") ?? [])).filter((id) => id !== emp.EMPNO);
                const manager = emp.reportingManagerId && emp.reportingManagerId !== emp.EMPNO ? emp.reportingManagerId : null;

                // ── Birthday ──────────────────────────────────────────────
                const birthMd = monthDayFromString(emp.dateOfBirth);
                if (birthMd && onCompanyPayroll && birthdayOn !== false) {
                    if (sameMonthDay(birthMd, todayMd)) {
                        const key = `celebration:birthday:${year}:${emp.EMPNO}`;
                        await send(emp.EMPNO, {
                            type: "birthday_today",
                            title: "Happy birthday!",
                            body: `Wishing you a great day from everyone at Engineering Cluster Pune, ${emp.name}.`,
                            severity: "info",
                            requiresAction: false,
                            dedupeKey: key,
                        });
                        for (const mate of teammates) {
                            await send(mate, {
                                type: "birthday_today",
                                title: `It's ${emp.name}'s birthday today`,
                                body: `${emp.name} (${emp.department ?? "Engineering Cluster Pune"}) is celebrating a birthday today.`,
                                severity: "info",
                                requiresAction: false,
                                dedupeKey: key,
                            });
                        }
                    }
                    for (const lead of birthdayLead) {
                        if (lead <= 0) continue;
                        if (!sameMonthDay(birthMd, shiftedMonthDay(today, lead))) continue;
                        const recipients = new Set<string>([...(manager ? [manager] : []), ...hrEmpnos]);
                        for (const r of recipients) {
                            if (r === emp.EMPNO) continue;
                            await send(r, {
                                type: "birthday_upcoming",
                                title: `${emp.name}'s birthday is in ${lead} day${lead === 1 ? "" : "s"}`,
                                body: `${emp.name} (${emp.department ?? "Engineering Cluster Pune"}) has a birthday coming up.`,
                                severity: "info",
                                requiresAction: false,
                                dedupeKey: `celebration:birthday-upcoming:${lead}:${year}:${emp.EMPNO}`,
                            });
                        }
                    }
                }

                // ── Work anniversary ──────────────────────────────────────
                const joinMd = monthDayFromDate(emp.dateOfJoining);
                if (joinMd && emp.dateOfJoining && anniversaryOn !== false) {
                    const anchorYear = emp.dateOfJoining.getFullYear();
                    if (sameMonthDay(joinMd, todayMd)) {
                        const years = yearsSince(anchorYear, joinMd, today);
                        if (years >= 1) {
                            const milestone = years % 5 === 0;
                            const key = `celebration:anniversary:${year}:${emp.EMPNO}`;
                            await send(emp.EMPNO, {
                                type: "work_anniversary",
                                title: milestone ? `${years} years at Engineering Cluster Pune - congratulations!` : "Happy work anniversary!",
                                body: `Today marks ${years} year${years === 1 ? "" : "s"} since you joined. Thank you, ${emp.name}.`,
                                severity: "info",
                                requiresAction: false,
                                dedupeKey: key,
                            });
                            for (const mate of teammates) {
                                await send(mate, {
                                    type: "work_anniversary",
                                    title: `${emp.name} - ${years} year${years === 1 ? "" : "s"} at Engineering Cluster Pune`,
                                    body: `${emp.name} (${emp.department ?? "Engineering Cluster Pune"}) completes ${years} year${years === 1 ? "" : "s"} today${milestone ? " - a milestone anniversary" : ""}.`,
                                    severity: "info",
                                    requiresAction: false,
                                    dedupeKey: key,
                                });
                            }
                        }
                    }
                    for (const lead of anniversaryLead) {
                        if (lead <= 0) continue;
                        if (!sameMonthDay(joinMd, shiftedMonthDay(today, lead))) continue;
                        const upcomingYears = yearsSince(anchorYear, joinMd, today) + 1;
                        if (upcomingYears < 1) continue;
                        const recipients = new Set<string>([...(manager ? [manager] : []), ...hrEmpnos]);
                        for (const r of recipients) {
                            if (r === emp.EMPNO) continue;
                            await send(r, {
                                type: "work_anniversary_upcoming",
                                title: `${emp.name}'s ${upcomingYears}-year anniversary is in ${lead} day${lead === 1 ? "" : "s"}`,
                                body: `${emp.name} (${emp.department ?? "Engineering Cluster Pune"}) completes ${upcomingYears} year${upcomingYears === 1 ? "" : "s"} soon.`,
                                severity: "info",
                                requiresAction: false,
                                dedupeKey: `celebration:anniversary-upcoming:${lead}:${year}:${emp.EMPNO}`,
                            });
                        }
                    }
                }
            }
        },
    });
}
