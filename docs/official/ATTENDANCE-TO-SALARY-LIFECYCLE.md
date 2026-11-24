# From punch to payslip: how the system works, step by step (2026-11-24)

This describes what the system does today, in order, for people on the company payroll and for contract workers. Values in **bold** are settings in Policy Configuration (current value shown); change them there and the calculation changes.

## Stage 0. What the system knows before anyone punches
| Information | Where it lives | What it controls |
|---|---|---|
| Employee record | Employee Master | Joining and exit date, shift class (Office, Housekeeping, Operator, Custom), custom start/end, "works a full day" tick, overtime eligibility and the person's own overtime threshold, work mode (Office / Onsite / Remote), date of birth, contractor |
| Salary structure | Salary structure (one open row per person) | Basic, HRA, conveyance, medical, flexi, gross, PF/ESI flags. Company staff: built from CTC. Contract workers: built from their monthly rate |
| Holidays | Holiday Calendar (HR adds by hand) | Paid holidays |
| Leave sheet and balances | Leave Management | Leave generated and used per month, previous year carried forward |
| Settings | Policy Configuration | Every number below |
| Device enrolment | Biometric enrolment | Which device code belongs to which person |

## Stage 1. The punch
1. The eSSL device (factory LAN) is read by the poller; each scan is stored raw (device code, time) once only (repeat reads do not duplicate).
2. The device code is matched to a person: an explicit enrolment first, otherwise the code equals the employee number. A scan that matches nobody is kept and flagged (unmapped punches).
3. For each affected person and day the system "folds" the scans into one attendance record. Whenever a scan arrives, that day is recalculated.

## Stage 2. Turning scans into the day's punch-in and punch-out
Three patterns, chosen per person:
- **Day staff** (office, housekeeping, custom day shift; also any Office-class person whatever their department): only that calendar day's scans count. First scan = in, last scan = out. A lone scan from 12:00 onwards is an out (the morning scan was missed), so the in is blank and the day is treated as arriving late. Scans less than 3 minutes apart count once.
- **Operators and contract workers** (can work nights): a day whose first scan is 15:00 or later is a night shift; its out is the next morning's first scan (before 14:00), which is then not that morning's in. Otherwise a day shift (first in, last out). A stray midday scan no longer stretches a day.
- **Full-day workers** (ticked "works a full day"): two pairs a day, day shift then night shift, in order in/out/in/out. Both pairs are stored and shown.
Hours = the time actually between each in and its out, added together. Scans in the future (device clock wrong) are ignored; the day is flagged for HR (missing punch-in, missing punch-out, more than 2 scans, implausible span, punch after exit).

## Stage 3. Which shift the day is judged against
In this order: a roster entry; the person's custom times; a night shift (evening first scan, no morning scan); then by class: Office (**09:30 to 18:30**), Housekeeping (**08:00 to 16:00**), Operator day (**08:00 to 20:00**) or night (**20:00 to 08:00**), Contract worker (**08:00 to 20:00**). Managers, heads and engineers on the company payroll count as Office unless marked Operator. Custom: the minimum full-day hours are the shift length less 15 minutes (a 12 hour shift from 08:30 is a full day at 11 h 45 m).
The record also gets: late (in after start + **15 minutes grace**), short hours (under the shift's minimum), and overtime hours for the day (below).

## Stage 4. Penalties (the part that can cost pay)
Run after every fold, month by month, over the whole month.
**Office staff and custom class** (rules apply from **2026-01-01**):
1. In by 09:45: on time.
2. 09:45 to 10:00 (**cut-off 10:00**): minor late. The first **3** a month are free; each after that is a half day.
3. After 10:00: half day every time (does not use up the free ones).
4. A worked day under **6 hours**: half day, but **1** such day a month is forgiven.
5. One penalty per day at most; no full-day penalty for office staff.
6. Holidays get no penalty. A weekly off worked: late only after the cut-off.
7. A day with no punch-in but a punch-out is treated as arriving just after the grace time (a minor late) (switchable).
Custom class uses the same rules measured from its own start time.
**Operators and housekeeping:** the older ladder on "red days" (late or short): first **3** a month free, the 4th is a **half day**, the 5th a **full day**, 6th onwards a **half day**.
**Contract workers:** no lateness penalties at all; they are paid for the days they work.
Days older than 14 days when first recorded (imports) get no retroactive penalty.

## Stage 5. The monthly register (the day-by-day picture)
For each person and each day of the month the system gives one code, checked in this order:
1. Before joining or after leaving: blank (these days are loss of pay later).
2. Weekly off (Thursday for office staff; operators follow the organisation's week-off setting; contract workers have none) with no punch: **WO** (paid).
3. A holiday: **PH** (paid). A birthday with no punch is also a paid day (switchable; not taken from leave).
4. A day after today: blank.
5. Approved full-day leave: **LV** (paid).
6. Approved half-day leave: **HA** with the leave half covered. If the other half is not worked (no punch, or arrival after **13:30** for first-half leave / after **10:00** for second-half leave) it is cut too: the person is paid only the approved half.
7. No punch: **A** (absent), except Onsite/Remote staff, who are presumed present.
8. A full-day penalty: **A**. A half-day penalty: **HA**. Otherwise **P** (present).
Then the **sandwich rule**: a run of weekly offs and holidays is unpaid only if the person was absent (full day) on the working day before **and** after the run.
Totals for the month: PR (days worked; a half day counts 0.5), AB (absent days; a half day cut is 0.5), LV, WO, PH, days lost to the sandwich rule, and arrears earned (below).

## Stage 6. Days lost, and how they are made good (loss of pay)
Days lost in a month = AB + days lost to the sandwich rule. They are made good in this order:
1. **Arrears first.** A weekly off that someone works counts 1 arrear day (0.5 for a half day); it earns no extra money. Arrears are counted from June 2026, carry from month to month, never expire, and HR can add weekly-off work that is not on the register. They are used against days lost in the same or any later month.
2. **Then earned leave** (casual leave). Balance = previous year carried forward + leave generated each month (1 a month from joining: the joining month if joined by the 15th, otherwise the next) − leave taken − leave adjusted. Days lost that are still uncovered are taken from the balance (never below zero), and the balance goes down by that many days. April to October 2026 stay at the figures keyed on the HR leave sheet; the system adjusts by itself from November 2026. (Both steps can be switched off.)
3. **Only what is left is loss of pay.**
Loss of pay = days lost still uncovered + days before joining or after leaving. **Paid days = days in the month − loss of pay.** Days in the month are real calendar days (28 to 31).

## Stage 7. The payslip for a person on the company payroll
1. Monthly components come from the salary structure: basic 50% of CTC, HRA 50% of basic, conveyance 1,600, medical 1,250, flexi = the balance to reach gross.
2. **Each component = monthly figure × paid days ÷ days in month**, rounded to the rupee. Gross = the sum.
3. **Overtime** (only if flagged eligible, switch on): each day's hours beyond the person's own threshold (for example 10 or 12) are overtime. Pay = one day's full-month gross ÷ days in month ÷ **8** per overtime hour. Added to gross.
4. **PF** = 12% of the basic actually earned when that basic is **15,000** or less; above that a fixed **1,800**.
5. **ESI** = **0.75%** of the gross actually earned (overtime included) when the full-month gross is at or below **21,000**; employer share 3.25%. Worked to 2 decimals.
6. **Professional tax** = **200** a month (**300** in February) when at least one day is paid.
7. Income tax is 0 on the payslip. The **advance** for the month (from the Advance Deduction page) is deducted last.
8. **Net pay = gross − (PF + PT + ESI + tax + advance).**
9. The payslip shows: worked days / month, paid holidays, weekly offs, arrear days (earned, used, left), leave adjusted, loss-of-pay days, total paid days / month, and the leave account (earned, taken including adjusted, balance).

## Stage 8. Contract workers, the differences
- **Pay structure:** from the agreed monthly rate (set when added): gross = the rate, basic half of it, the rest HRA and flexi as stored; no conveyance or medical; **no PF and no ESI** (the contractor carries them).
- **Attendance:** no weekly off, no lateness penalties, no half-day-late rules: they are paid for days present. Paid holidays still apply. Day or night shift by their scans (or two pairs a day if "works a full day").
- **Loss of pay:** a day with no punch is a lost day. There are no arrears (no weekly off to work) and no leave balance, so every lost day is loss of pay.
- **Pay per day:** monthly rate ÷ days in month × paid days.
- **Overtime:** only if flagged. For full-day (24 hour) workers the first **8** hours are normal pay and the rest, 16 hours on a full 24 hour day, is overtime at the single rate (one day's gross ÷ days ÷ 8 per hour), so a full 24 hours pays three days' worth.
- **Professional tax** is still deducted at the company amount (200 / 300) when paid for any day. **Confirm** this is intended for contract workers.
- **Contractor billing** (Management Insights): man-days present and overtime at each contractor's rates.

## Stage 9. When it is calculated, saved and sent
1. Every scan, correction, leave decision or policy change triggers a recalculation of the current and previous month's saved payslips (the Salary & Payroll page also refreshes by itself every minute).
2. The Salary & Payroll page shows the live figures: days in month, paid days, arrears used, leave adjusted, LOP days, net. HR can overwrite paid days for a person (for example a mid-month exit); that overrides the automatic figure.
3. "Generate" saves the payslip; nothing is emailed until HR chooses to send it. A month still in progress counts its future days as paid until they pass, so regenerate after month end.
4. Attendance corrections: an employee or a department head (with a reason) raises one; HR approves with a tick; only an HR approval changes the attendance record, and the payslip then updates.
5. Policy changes are logged for senior management only.

## What can go wrong, and where HR sees it
| Situation | What the system does |
|---|---|
| Missing morning or evening scan | Day flagged for review; missing in counts as late; missing out leaves hours blank |
| Device clock wrong / future scan | Ignored for the out; flagged |
| Person not enrolled on device | Scans kept as unmapped; person shows absent until mapped |
| Joined or left mid-month | Days outside employment are loss of pay; pay is prorated |
| Absent a whole month | All days lost; arrears and leave used first, rest loss of pay; no PT |
| Leave balance negative | No further adjustment; lost days stay loss of pay |
| Blank or broken numbers | Payslip never shows NaN; falls back to a 30 day month with no loss of pay |
| Setting typed wrongly (12 instead of 0.12, 25:00) | Policy page refuses the save and says which value |
