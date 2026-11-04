# Attendance register and payroll rules (as built 2026-11-03)

These are the rules the HR sheet follows, now carried by the system. Every number that can change (PF cap, Diwali length, leave rate) lives in Policy Configuration, not in code.

## Attendance register (Master Export and individual export)

One cell per employee per day, then totals. The Excel export reproduces the HR sheet: weekday row above the date row, colour coding, and the same total columns. HR and Senior export everyone (one sheet per company); a Manager exports their own department; an employee exports themself.

| Code | Meaning | Colour |
|---|---|---|
| P | Present | white |
| A | Absent (no punch, or a full-day penalty) | red |
| HA | Half day (half present, half absent) | dark blue |
| WO | Weekly off (Thursday, set in Company Settings) | yellow |
| PH | Paid holiday | amber |
| LV | Approved leave (paid) | light blue |

Totals, as in the sheet:

- PR = P + half of HA (days worked)
- AB = A + half of HA (days lost)
- TD = PR + WO + PH + LV + Arrears Days (days payable)
- Arrears Days is a manual adjustment for pay carried from earlier months. It exports as 0 until HR enters one.

Order of precedence for a day: not yet joined or already left (blank), weekly off, holiday, future (blank), full-day leave, half-day leave, then the punch record.

Note: in the sheet, HA behaves as a half day (Tushar: 3 HA, 4 A gives AB 5.5). The system follows that arithmetic.

Code: `rag_backend/src/utils/attendanceRegisterCore.ts` (rules), `services/attendanceRegister.service.ts` (data), `services/attendanceRegisterExcel.ts` (workbook). The payslip screen reads the same register, so payslip days always agree with the export.

## Calendar colours (employee attendance drawer)

Weekly off grey with a cross, holiday yellow, leave taken blue, absent red, present green, late amber.

## Holidays

26 Jan, 1 May (Maharashtra Day / Labour Day) and 15 Aug are added automatically for every year. Diwali is worked out from the lunar calendar each year (Lakshmi Pujan plus the next three days, 4 days in all, `holiday.diwali_days`). 2026 gives 8 to 11 November. HR can edit or delete any of these; a deleted one is not re-created. Code: `utils/holidayRules.ts`, `services/holiday.service.ts`.

## Leave

Every employee earns 1 casual leave a month (`leave.cl.monthly_accrual`), 12 a year, and it accumulates and carries into the next year (`leave.cl.lapse_at_year_end` off). Sick and earned leave no longer accrue. Joiners earn pro-rata for the joining month. The accrual job runs with the daily batch and at server start, and fills in any month it missed.

## Payslip

- PF: basic above `statutory.pf_wage_ceiling_monthly` (15000) pays `statutory.pf_contribution_cap_monthly` (1800, change to 3000 when needed); at or below pays 12% of basic. Applied to the basic actually earned in the month, for employee and employer.
- Overtime: only employees flagged in Employee Master. Two today: 12 hours a day, and 10 hours a day. Rate = one day's gross / days in month / 8 hours (`payroll.overtime_hours_per_day_divisor`).
- Days are shown separately (worked, holidays, weekly off, leave, loss of pay); each paid day pays the same per-day amount.
- Casual leave account on the payslip: earned, taken this month, balance, and the amount for the leave taken.

## Levels and access

| Level | Sees |
|---|---|
| Junior | their own data |
| Manager (heads of department; HR is a manager too) | attendance and leave of their own department, and approves leave first. Never salary, payslips or other money |
| Senior (directors, senior management) | everything, including the audit log |

Leave goes to the department's manager first, then to HR. Code: `middleware/accessScope.ts`, `services/approvalWorkflow.service.ts`.

## Adding an employee by hand

Employee Master, Add employee. The biometric code (the number punched on the eSSL device) links the person to the device; punches the device already sent are attributed and counted straight away. An unknown device code can also be added from Biometric Devices, Unmapped punches, Add as employee.

## Diwali bonus (backend only, not on payslips)

Office staff on the company's own payroll only (operators, housekeeping and contractor labour are excluded). The financial year runs April to March (`bonus.financial_year_start_month`). Bonus = 8.33% (`bonus.diwali_percent`) of the salary for the period from the later of 1 April and the joining date, up to the Diwali date, never more than one year. Someone who joined in August is paid on August to Diwali only. Salary base is the annual gross (salary structure, else worked out from the annual CTC). Sheet: `GET /api/payroll/diwali-bonus?year=2026` (HR and Senior only). Rules: `utils/bonusRules.ts`. Open points to confirm: whether the period should end at Diwali or at 31 March, and whether loss-of-pay days reduce the base (today they do not).
