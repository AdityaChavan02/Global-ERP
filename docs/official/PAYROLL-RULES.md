# Payroll, attendance and leave rules as built (2026-11-15)

For discussion with HR and the owner. Each rule says what the system does today. Items marked **ASK** are choices we should confirm.
Code references are in brackets. Figures such as 15 minutes or 10:00 come from Policy Configuration unless noted.

## A. Pay for the month

| # | Rule | Where |
|---|---|---|
| A1 | The monthly pay comes from the person's salary structure: basic = 50% of CTC, HRA = 50% of basic, conveyance 1,600, medical 1,250, flexi = whatever is left to reach gross. Contract workers: basic 50% of their monthly rate, HRA 50% of basic, rest flexi. | `salaryStructure.service.ts` |
| A2 | Days in the month are calendar days (28 to 31). The "per-day amount" is monthly gross divided by those days. | `payslipCalculator.ts` |
| A3 | **Paid days = days in month − loss-of-pay days.** Every pay component is multiplied by paid days / days in month and rounded to the rupee. Gross is the sum of the rounded parts. | `payslipCalculator.ts` |
| A4 | **PF** is 12% of the basic actually earned when that basic is 15,000 or less; above 15,000 it is a fixed 1,800. Contract workers have no PF. | `pfRule.ts`, `payrollRules.ts` |
| A5 | **ESI** is 0.75% of the gross actually earned (employer 3.25%) for people whose structure gross is 21,000 a month or less. Worked to 2 decimals (not rounded up to the next rupee). Overtime is part of the base. Example: 18,064 earned gives 135.48. | `payslipCalculator.ts` |
| A6 | **Professional tax** is a flat 200 whenever paid days are above zero. | `payslipCalculator.ts` |
| A7 | **Income tax (TDS)** is 0 on the payslip. The offer-letter figures use the new regime but are not deducted. | `payslipCalculator.ts` |
| A8 | **Overtime** is paid only to people flagged in Employee Master. Hours past their own daily threshold (for example 12 or 10) are paid at one day's gross ÷ days in month ÷ 8 per hour, added to gross. | `payrollRules.ts` |
| A9 | **Advance** is deducted last, from the Advance Deduction page. | payslip calc |
| A10 | **Net pay** = gross − (PF + PT + ESI + TDS + advance), 2 decimals. | `payslipCalculator.ts` |
| A11 | Days before a person joined or after they left count as loss of pay. | `payslipController.ts` |

## B. Which days are lost

| # | Rule |
|---|---|
| B1 | Office staff: arrival up to 09:45 is on time. 09:45 to 10:00 is a minor late; the first few a month are free (Policy Configuration), each after that is a half day. After 10:00 is a half day every time. A worked day shorter than the minimum hours is a half day, with a monthly allowance. One penalty per day at most. |
| B2 | A **missing punch-in** with a punch-out later in the day (the morning scan was missed) is shown with a blank punch-in and counted as arriving after 09:45, a minor late. A lone scan from 12:00 onwards is a punch-out; a lone morning scan is a punch-in. Scans less than 3 minutes apart count once. Operators and night workers keep their own night-shift pairing. |
| B3 | **Custom shift class**: HR gives a start and end time. Grace is 15 minutes, the late cut-off is start + 30 minutes, the day counts as full after (shift length − 15 minutes) hours. A 12-hour shift from 08:30 ends at 20:30. |
| B4 | **Weekly off** is Thursday (office staff only; contract workers have none). A Thursday worked with a punch shows as a day worked and becomes an arrear (see D). A late arrival on a weekly off is a half day only after the cut-off. |
| B5 | **Sandwich rule**: a run of weekly offs and holidays is unpaid if the person was absent (full day) on the working day just before and just after it. Absent on only one side, or present, or on leave or half day: paid. A Diwali block is judged as one run. The unpaid days count as lost days. |
| B6 | **Half-day leave**: the other half must be worked. With the first half off, a punch after 13:30 (or none) also cuts the working half. With the second half off, a punch after 10:00 (or none) cuts the morning. The person is then paid only the approved half. Leave records now say which half. |
| B7 | Approved full-day leave is a paid day. Public holidays are paid days (subject to B5). |

## C. Loss of pay: the order (new rule)

Days lost in a month are: absences + half days cut + weekly offs/holidays lost to the sandwich rule.

1. **Arrears are used first** (rule D).
2. **Then earned leave**: the casual-leave balance is reduced by the days adjusted. The "leave earned / leave taken / balance" on the payslip move accordingly, and a line shows how many days were adjusted against lost days.
3. **Only what is still left is loss of pay** and reduces pay.

Details:
- Leave balance = previous year brought forward + leave generated each month − leave taken − leave adjusted. Adjustment never takes the balance below zero.
- Leave generated for the month is added when the system credits it (at month end); the current month's leave is not usable until then. **ASK**: should the current month's 1 day be usable straight away?
- **Starts from November 2026.** April to October 2026 are the months HR keyed on the leave sheet; those months stay at HR's figures (leave used counts against lost days, nothing extra is adjusted), so the sheet's balances do not move. **ASK**: should Aug to Oct also be re-done under the new rule? That would use up balances (for example Manisha's 6.5 at end of October would drop to 0).
- The stored balance is kept in step with this ledger (only the "used" figure is updated) so leave applications see the days already adjusted.

## D. Arrears

- A weekly off that someone works earns 1 arrear day (0.5 for a half day). It earns no extra money; the day was already paid.
- Arrears are used first, against lost days (rule C1), in the same month or any later month.
- **They never expire** and carry across financial years. Counted from June 2026 (where the HR arrears sheet starts).
- HR can add weekly-off work that is not on the register (Leave Management, Arrears tab). Abhijeet Umrani's 9 days (5 Jul to 31 Aug) were added this way.
- Payslip days block: worked days / month, paid holidays, weekly offs (offs only), arrear days (earned, used, left), loss-of-pay days, total paid days / month. Total paid days = worked + paid holidays + weekly offs + leave + arrears used + leave adjusted.

## E. Leave

- Leave sheet (Leave Management): generated and utilised by month, previous year, this year, previous + this, balance. April to October 2026 loaded from the HR sheet. Later months: generated from the accrual log, utilised = approved leave + days adjusted by the system.
- Leave approvals: HR sees an Approvals tab, with a tick to approve and a cross to reject (reason asked).
- Casual leave rule in the system: starts after one year of service, 1 a month. The HR sheet gives 1 a month from joining to new joiners (Jayashree, Rajpal, Roshan, Amol). **ASK**: which rule from November?

## F. Recheck of the numbers (178 stored payslips, Aug to Oct 2026)

Checked for every payslip: gross = sum of its parts; deductions add up; net = gross − deductions; paid days = days in month − loss of pay; ESI = 0.75% of gross earned; PF never above 1,800.
- **No arithmetic errors found.**
- 3 payslips (Prasad Chalake Sep and Oct, Tipanna Nikumbhe Sep) show leave used on the HR sheet with no lost day in the attendance, so the leave line and the days do not reconcile. HR should confirm those days.
- 23 to 25 contract-worker payslips in Sep and Oct have 0 paid days (no punches; several are placeholder names). They existed before; Aug had 25 of these, which were not created.

Points to settle:
1. **PT is a flat 200 every month.** Maharashtra tax is 200 a month with 300 in February for men on gross above 10,000, and women are exempt up to 25,000. **ASK.**
2. The salary structure's own ESI figure (for example 145.16 a month for gross 20,000) does not equal 0.75% of gross (150). It is now used only to say who is covered. Employer ESI follows that flag.
3. PF is on the basic actually earned, so a part month with basic dropping under 15,000 pays 12% of the lower figure.
4. A month still in progress counts its future days as paid until they pass; regenerate after month end.
5. Leave balances carry forward indefinitely in the ledger. Confirm the year-end rule (carry or lapse).
6. TDS is 0 on payslips.
7. ESI is to 2 decimals; the statutory practice is to round up to the next rupee.

## G. Remaining incomplete items

**Needs the owner or HR to decide**
- The ASK points above (PT, leave accrual rule, Aug to Oct under the new leave rule, current-month leave, ESI rounding, year-end leave).
- Tushar Gaikwad's June "generated leaves" is 20 on the HR sheet (loaded as 1).
- Hosting, desktop and mobile build (needs the owner's decisions; selfie and location punches must follow compliance register R3).
- Subhash Kamble is on the leave sheet but missing from Employee Master.
- Sagar Shinde's senior login (the owner sets senior users).

**Built but not yet clicked through as the right person**
- Rajesh (Management Insights, reminders, issue action), a department head (Team Reviews, Request correction), Dipali (corrections queue), Manisha (no No-Dues / Full & Final).
- Custom shift form, the HR approvals tick and cross, and the leave half-day picker were built and tested in code, not submitted in the app.
- Recruitment (open a role, candidates, rounds), onboarding approval, Employee Master edit with Level, Add Employee for each employment type, single payslip PDF preview and download, exit flow.

**Engineering follow-ups**
- Senior management read-only on the remaining HR pages: move the other `requireHrDepartment` routes to `requireArea`, hide edit buttons for view-only areas.
- Management Insights v2: month-on-month trends, payroll cost per department, leave liability, contractor billing against attendance.
- Two tests in `tests/hrms/rbac.test.ts` fail, and 32 test files do not load without a test database; neither was caused by recent work.
- `prisma migrate deploy` is blocked by an old failed migration row (P3009); migrations have been applied by hand with psql.
- Inline "Shift class" edit in the Employee Master list cannot set custom times (use the edit drawer); the older `EmployeeEditPage` has no custom option.
- Self-service "my-*" pages return 400 for logins with no employee record.

**Older open items**
- Three-role mapping for everyone from admin; August advances (owner to provide); August contractor (Swami / Shivanya) comparison; placeholder contractor names ("Swami contractor 115 (name to confirm)"); operators' late rules for months before October; 82 unmapped August punches (device codes 224, 225, 226); verify stored payslips against salary structures after HR confirms the rules above.

## H. Added 2026-11-16: settings, punches and roles

**Policy Configuration** now has one Save at the top (everything is checked first; nothing is saved if a value is invalid). Every change is written to a log that only senior management can read (Management Insights, "Policy changes") and senior management is notified; HR and others are not told. Settings you can now switch or edit:
- Pay: PF on/off, ESI on/off and the ESI ceiling (applied when each payslip is worked out), Professional Tax on/off with a monthly and a February amount, overtime on/off and the hours in a pay day, regular hours for full-day (day + night) workers, arrears on/off, leave adjustment on/off.
- Attendance rules: sandwich rule on/off, half-day-leave late cut on/off with both cut-off times, missing punch-in counts as late, birthday is a paid day.
- Shift timings by class: office, housekeeping, operators day and night, contract workers.
- Leave types: casual, sick, earned, comp-off, PMS, maternity, paternity, miscarriage and the bonus leaves each have an on/off switch; their values are greyed out until the switch is on. A switched-off type cannot be applied for and is not credited.
- Notifications: birthday (everyone or department only) and anniversary on/off; emails on/off; holidays added automatically on/off (default off: HR adds every holiday by hand).

**Punches.** Day staff (office, housekeeping, custom day shift): the day's own scans only; first in, last out; a lone scan from 12:00 is a punch-out. Operators who can work nights: a day starting with an evening scan is a night shift whose out is the next morning; a stray midday scan no longer stretches a day to 24 hours. Full-day workers (tick "Works a full day" in Employee Master): two pairs a day, day shift then night shift, both shown; total hours minus the regular hours (8) are overtime at the single rate. Office staff in Lab, Laser Shop and Machine Shop are now treated as day staff (they were wrongly treated as night-capable because of their department).

**Birthdays** are a paid day when the person does not come in (switchable). HR and everyone else see a birthday notification for people on the company payroll.

**Department heads** see a read-only card: ordinary details and emergency information only.

**Recruitment.** Role titles are free text saved with a capital first letter on every word; a new title is saved to the dropdown with the Save button (or by opening the role). The old fixed list and the test candidates and onboarding samples were removed (a copy of what was deleted is in `backups/`).

**Email.** Sent through Resend; payslips from finance@enggclusterpune.com, recruitment and onboarding from training@enggclusterpune.com. The credentials on this server are still placeholders, so no email can be sent until real ones are put in the server settings; Recruitment shows a warning for this. Nothing called "shivam" exists in the code, settings or database.

## I. Added 2026-11-25: email, approvals, payroll scope

- **Email** goes through Resend. The key is `RESEND_API_KEY`, kept in a `.env` file next to `docker-compose.yml` (not in git). Payslips are sent from finance@enggclusterpune.com; recruitment, onboarding and all other mail from training@enggclusterpune.com. Switches in Policy Configuration: all email, payslip email, recruitment email.
- **Who gets a payslip:** a person with a personal email gets their own mail. A person with no personal email, and every contract worker, is included in one mail to the department mailbox with every payslip attached as a PDF (Policy Configuration, Department Emails). Addresses on `erp.local` are sign-in names, not mailboxes. Payslips are sent only when HR presses Send on Salary and Payroll, and only after the confirmer (Dipali, EMP006) has confirmed the month.
- **Payroll scope:** Salary and Payroll and payslip emails cover only the departments listed in Policy Configuration (now Laser Shop and Store; Tipanna is in Store and his payslip goes to laser@).
- **Leave approval:** a department head approves leave for their department; a department head's own leave (and HR, senior management, or anyone with no department head) goes to the director only. HR does not approve leave; HR applies it for a person from Leave Management and it is approved at once.
- **Payslip PDF:** drawn by the server in one design for download, preview and email: centred A4, soft shading instead of heavy table borders, bank and PAN masked.
