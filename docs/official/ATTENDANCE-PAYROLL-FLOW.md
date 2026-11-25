# Attendance, leave, arrears and pay: how it works, and what changed on 25/11/2026

## 1. The flow, from a punch to a payslip

1. **Punch.** The device (or self-service) records a punch. The day is folded into one attendance record (in, out, hours).
2. **Judge the day.** For office staff (and anyone on a custom shift) the rules in section 2 decide: on time, late, short day, and what it costs (nothing, or half a day).
3. **Register.** Each day becomes a code: present, half day, absent, weekly off, holiday, approved leave. A weekly off or holiday between two absent days is not paid (sandwich rule). A weekly off that was worked earns an arrear (over 6 hours = 1 day, over 4 hours = half a day).
4. **Days lost.** Lost days = absent days + the cut half of half days + weekly offs lost to the sandwich rule. An approved leave day is **not** a lost day: it is paid and comes out of earned leave.
5. **Making lost days good, in this order:** (a) arrears (weekly offs worked), then (b) earned leave, from November 2026 (earlier months keep HR's leave sheet), then (c) what is left is **loss of pay**.
6. **Payslip.** Every earning is shown in full for the month; loss of pay is the first deduction. PF follows the basic actually earned, ESI the gross earned, professional tax is a fixed amount. All rates come from Policy Configuration.

Your suspicion about leave and arrears was **right as a description of how it already worked**: a day with leave applied is paid from earned leave; an absence with no leave applied is covered by arrears first and then by earned leave. This is now covered by tests (`leaveAdjustmentOrder.test.ts`).

## 2. The rules for office staff, from today

| Rule | Setting | Value |
|---|---|---|
| Shift | Office staff: shift start / end | 09:30 to **18:00** (was 18:30) |
| On time until | start + grace | 09:45 |
| Free lates a month | Free lates per month | **3, counting every late arrival, including after 10:00** |
| From the 4th late | | half a day each |
| Short day | Minimum hours for a full day | under 6 hours |
| Short leave | Short leave: leave at or after | **15:00** (new setting) |
| Short leaves a month | Short leaves allowed per month | 1 |
| Short leave needs | | not arriving after the late cut-off (10:00) |
| Switch | Free lates also cover arrivals after the cut-off | on. Off restores the older rule where a late after 10:00 was always a half day |

Late six times: the first three are free (pale yellow on the calendar), the last three cost half a day each (dark). Arrears and leave are then used on those three half days only.

A short day left before 15:00 is a half day and does not use the short leave.

## 3. What was wrong, and fixed

| Fault | Effect | Fix |
|---|---|---|
| The office shift end was 18:30 in Company Settings, in two groups of Policy Configuration and as minimum hours 8.75 | Different parts of the product used different shifts | One shift. Changing it in any of the three places changes the others. Minimum hours follow the shift (8.25) |
| Pravin Guthe and Dipali Dongare had a custom shift saved as **09:30 to 06:00** | The system read it as a 20-hour shift, so almost every day was a half day, and a worked day of 11 hours was "short" | Both are on the office shift. Their attendance was corrected (482 days). A shift past midnight longer than 16 hours is now refused with a message |
| Lates after 10:00 were a half day every time | People paid half a day from their first late | The first three lates of a month are free whatever the time |
| A short day was forgiven once a month whatever time the person left | Days of 3 hours were forgiven | Forgiven only as a short leave: left at 15:00 or later, not late after 10:00 |
| No calendar colour for a late that cost nothing | Free and cut lates looked the same | Pale yellow = free late, dark = half day cut, teal = short leave. In the attendance calendar and in the Excel sent with payslips |
| Compliance score counted free lates | Free lates lowered the score | Only lates that cost a half day count |
| Every punch or change refreshed **all** saved payslips of two months, for everyone | Wasteful, and could overwrite hand-corrected payslips | Only the person and month that changed are marked; a short while later only those payslips are recalculated. Later months refresh only when arrears or leave balances carried forward actually changed |
| Saving a setting recalculated nothing | A saved rule did not reach the payslips | Saving a setting recalculates only what it touches, only for open months (current and previous) that finance has not confirmed |
| Four settings did nothing | Double-shift regular hours, "count late and short hours together", casual-leave accrual (done earlier) | Wired |
| Punch status colours used fixed 15 and 30 minutes | Ignored the grace and cut-off settings | Read from the settings |
| Shift labels and default punch times said 18:30 in six screens | Wrong after the change | Read from the saved shift |
| A policy change could not notify senior management if one senior login had no employee record | Silent failure, every time | Skipped, others notified |

## 4. What changed in the pay (all months from Aug 2026 revised)

Half-day cuts by month, before to after: Jan 65 to about the same, Mar 82 to 80, Apr 79 to 73, May 84 to 80, Jun 82 to 81, Jul 116 to 114, Sep 97 to 93 (the remaining months moved by one or two). 88 half days became free; 46 lates that used to be free became half days because free lates are now shared with lates after 10:00; 24 short days of under 15:00 departures lost their forgiveness. The effect on pay is small because most people are late only a few times.

Payslips changed (payroll employees, net pay):

| Month | People | Up | Down | Net total |
|---|---|---|---|---|
| Aug 2026 | 5 | 2 | 3 | -473 |
| Sep 2026 | 6 | 5 | 1 | +2,935 |
| Oct 2026 | 4 | 2 | 2 | +43,057 |

Largest: Pravin Guthe Oct +33,870 and Dipali Dongare Oct +10,556 (the wrong shift was cutting 10 to 12 days). Tushar Gaikwad Oct -1,128 (short days before 15:00 now cost half a day). Every other change is under 1,000.

**Check these:** October was confirmed by finance and the Laser payslips were emailed. Pravin's, Dipali's and Tushar's October payslips now differ from what was sent.

After the revision, all 77 payroll payslips were checked for: gross = sum of parts, deductions = sum of parts, net = gross less deductions, paid days = days less lost days, PF = rule on the basic earned, employer PF = employee PF, professional tax = setting, and a fresh recalculation from live attendance. 75 pass. The two exceptions are Pravin's August and September (see below).

## 5. Decisions for you

1. **Pravin Guthe is on a "double shift" pattern**, so he earns overtime beyond 8 hours a day: Aug 22,406, Sep 14,903, Oct 24,926 by the rule. His Aug and Sep payslips were hand-set without overtime, and I left those two exactly as they were. October already carried the overtime. Is the double-shift pattern right for him?
2. **Free lates after 10:00.** I followed your wording (first three lates free, any time). If lates after 10:00 should not be free, turn the switch off.
3. **HR's leave sheet (Apr to Oct)** holds the leave HR used against lost days. A few of those days are no longer lost under the new rule, but HR's utilised figure stands. HR should review Gauri Karve (Oct).
4. **Leave settings that do nothing:** annual days for casual, sick and earned leave; earned and sick leave accrue 0 a month while their annual days say 18 and 6; notice periods; maternity, paternity and miscarriage paid time; birthday and anniversary bonus days; probation deadline reminder; leave approval escalation hours. They need your rule before they are wired.
