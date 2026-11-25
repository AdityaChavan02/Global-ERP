# Payroll and policy consistency audit: tranches 1 to 3

Date: 25/11/2026. Method: read every place that works out salary, PF, ESI, PT or CTC; compared them; changed the Policy Configuration values on a live database and checked every screen follows; ran the old and new behaviour side by side. Findings are only faults that existed.

## Faults found and fixed

| # | Fault | Effect | Fix |
|---|---|---|---|
| 1 | Employee Master salary preview used its own copy of the formula: PF 12% always, HRA 50%, fixed constants | Dipali showed PF 2,160 and gross 32,974; payroll actually paid PF 1,800 and gross 36,000 | The preview now comes from the server, from the same calculation payroll uses, on her real salary structure |
| 2 | The PF rule existed in four copies; only payslips used the ceiling and cap, and the cap applied only above the ceiling | Changing the cap in Policy Configuration changed payslips but not the master, offers or structures | One rule in one file. Cap at or above the ceiling, rate below it. Every screen reads the saved values |
| 3 | CTC split used hardcoded 50% / 50% / 19,200 / 15,000 / 2,400 / 4.81% / ESI rates in the browser and the server calculator, while Policy Configuration held the same keys unused there | Editing any of those settings did nothing for offers and previews | All now read from Policy Configuration |
| 4 | Server structure breakup subtracted both employee and employer PF from CTC, the offer calculation subtracted one | The same CTC produced two different salaries | CTC = gross + employer PF + gratuity everywhere |
| 5 | A salary change (Employee Master edit or finance confirmation) updated the CTC field only; payroll uses the salary structure | A revised salary did not reach payslips | The structure is revised to the new CTC (same shape, PF and ESI recomputed from policy) and the old one kept as history |
| 6 | Payslips saved whatever amounts the browser posted | A stale tab or edited request could put wrong money on a payslip | After every save the server recalculates the payslip from structure, attendance and policy |
| 7 | An old payslip generator in AdminDashboard (no structure, no policy) was never wired to a button but could overwrite payslips | Latent | Removed |
| 8 | "Preview monthly payslip" in the employee drawer downloaded the old format | Wrong format, a download | Server-drawn PDF in a side panel, nothing downloaded |
| 9 | Loss of pay was folded into every earning, so basic, HRA and the rest showed reduced | Payslip did not show the deduction | Full earnings, then "Loss of pay (n days)" as the first deduction. Net pay unchanged. PF still follows the basic actually earned |
| 10 | The Excel salary explanation quoted "12%", "INR 1,800", "INR 15,000", "21,000", "INR 200 / 300" as fixed text | Stale after any policy change | Text built from the saved values |
| 11 | February professional tax fell back to 200 in the calculator while the setting is 300 | Wrong only if the setting could not be read | Fallback matches the setting |
| 12 | `leave.cl.monthly_accrual` was never read; casual leave always accrued 1 a month | Setting did nothing | Accrual uses the setting |
| 13 | A CTC too low for the standard split showed an offer table whose parts exceeded the CTC | Wrong figures shown | No table is shown below the floor; the structure screen already refused it |
| 14 | `SubmissionDetailDrawer.tsx` had a stray closing tag (from an earlier scripted edit) | The page failed to compile in the dev server | Fixed |
| 15 | Frontend type-check was never run on the whole app | Three type errors had gone unnoticed | Whole app now type-checks clean |

## Who sees money (new rule)

Salary and payroll belong to the finance department. HR department logins, Manisha Sujay included (now in the HR department), hold every HR area except Salary and Payroll. Finance (Dipali) holds payroll in full; the director and senior management can view it. Enforced on the server: payslips, advances, bonus, salary structures, PF/ESI/PT and CTC settings, salary history, and the CTC fields on Employee Master (removed from responses and ignored on save). The screens follow.

## Verified by test

`payrollEngine.test.ts` (9 unit tests: PF rule, one engine, structure revision, loss of pay, low CTC). An end-to-end run on the live database changed the PF ceiling and cap to 25,000 / 3,000, confirmed the master, structure, payslip and policy endpoint followed, and restored them. 24 access checks on money visibility. `scripts/check-payroll-parity.sh` fails if the browser and server copies of the calculators ever differ.

## Settings in Policy Configuration that no code reads yet

Changing these today does nothing. They need your rule, not a guess:

- Notice period (manager and employee, probation and confirmed, interns) : the exit flow records only "notice served".
- Maternity, paternity and miscarriage paid duration; annual days for CL, EL, SL; EL cap cycle; comp-off against the planned-leave cap.
- Birthday and anniversary bonus leave days; probation deadline reminder lead time; leave approval escalation hours.
- Double-shift regular hours.
- The office, housekeeping, operator and contractor shift start and end times are read through a computed key and are in use.

## Decisions for you

1. Existing salary structures (68) follow the company sheet (gross equals CTC, HRA 40% of basic); the offer split for a new hire is different (CTC includes employer PF and gratuity). A new hire's structure therefore starts from the offer split. Which should apply to new people?
2. PF follows the basic actually earned after loss of pay (as before). Say if it should follow full basic.
3. Salary Decisions still lets HR record a quote. Under the new rule that is a monetary step; keep, or move to finance?
4. Bank details stay visible to HR (onboarding needs them). Say if they should go to finance too.

## Test side effects, disclosed

While testing I recalculated Dipali's September payslip, which replaced it with a figure from today's attendance (11 lost days). I restored the amounts, lost days and deductions to the values I had recorded; the day-split detail (worked, weekly off, arrears) on that one payslip was rebuilt, not recovered. Please recheck September for Dipali. A test also set Jayashree Hande's mobile to a dummy number; I restored it to blank from the 4 November backup, which may not be her current number.
