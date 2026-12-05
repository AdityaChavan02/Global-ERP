/* Human-readable labels, plain-English descriptions, and dropdown options
 * for every HRMS policy key, so HR can read and edit these without knowing
 * the underlying dot-path key or risking a typo in a value the business
 * logic actually branches on. Read-only keys are ones the backend currently
 * fetches but doesn't yet branch on more than one value for, so presenting
 * them as an editable dropdown with only one real option would be
 * misleading rather than helpful. */

export interface PolicyFieldMeta {
  label: string;
  description: string;
  options?: { value: string; label: string }[];
  readOnly?: boolean;
  /** For number fields: a plain-language unit shown next to the value. */
  unit?: string;
}

const PENALTY_OPTIONS = [
  { value: "NONE", label: "No penalty" },
  { value: "HALF_DAY", label: "Half-day deduction" },
  { value: "FULL_DAY", label: "Full-day deduction" },
];

export const POLICY_FIELD_META: Record<string, PolicyFieldMeta> = {
  "leave.cl.annual_days": { label: "Casual Leave: days per year", description: "Casual Leave an employee earns over a full year (1 per month = 12). It is earned month by month, not granted up front.", unit: "days" },
  "leave.cl.monthly_accrual": { label: "Casual Leave: monthly accrual", description: "Casual Leave credited to every employee each month. It accumulates, so unused days stay available.", unit: "days/month" },
  "leave.cl.lapse_at_year_end": { label: "Casual Leave: lapse at year end", description: "Off: unused Casual Leave carries into the next year and keeps accumulating. On: the balance resets to zero every 1 January." },
  "leave.sl.annual_days": { label: "Sick Leave: days per year", description: "Total Sick Leave granted to a confirmed employee each year.", unit: "days" },
  "leave.sl.monthly_accrual": { label: "Sick Leave: monthly accrual", description: "Sick Leave credited automatically at the end of each month.", unit: "days/month" },
  "leave.el.annual_days": { label: "Earned Leave: days per year", description: "Total Earned Leave granted to a confirmed employee each year.", unit: "days" },
  "leave.el.monthly_accrual": { label: "Earned Leave: monthly accrual", description: "Earned Leave credited automatically at the end of each month.", unit: "days/month" },
  "leave.el.carry_forward_cap_days": { label: "Earned Leave: carry-forward cap", description: "Maximum Earned Leave balance an employee may carry forward at the cap checkpoint.", unit: "days" },
  "leave.el.cap_enforcement_cycle_years": { label: "Earned Leave: cap check frequency", description: "How often the carry-forward cap is enforced.", unit: "years" },
  "leave.el.overflow_treatment": { label: "Earned Leave: balance above the cap", description: "What happens to Earned Leave above the carry-forward cap at the checkpoint. Currently always lapses; there is no encashment or further carry-forward option built yet.", readOnly: true },
  "leave.probation.monthly_accrual_days": { label: "Probation Leave: monthly accrual", description: "Combined leave credited each month to employees still on probation, in place of CL/SL/EL.", unit: "days/month" },
  "leave.planned_leave.monthly_cap_days": { label: "Planned leave: monthly cap", description: "Maximum CL/SL/EL days an employee can take in a single month without requiring management override.", unit: "days" },
  "leave.planned_leave.min_advance_notice_days": { label: "Planned leave: minimum notice", description: "How many days in advance CL/SL/EL must be applied for before it requires management override.", unit: "days" },
  "leave.pms.monthly_days": { label: "Female PMS Leave: monthly days", description: "Days of Female PMS Leave granted per month.", unit: "days/month" },
  "leave.pms.carry_forward": { label: "Female PMS Leave: allow carry-forward", description: "Whether unused PMS Leave carries forward to the next month." },
  "leave.maternity.paid_months": { label: "Maternity Leave: paid months", description: "Number of fully paid months granted for maternity leave.", unit: "months" },
  "leave.paternity.paid_working_days": { label: "Paternity Leave: paid working days", description: "Number of paid working days granted for paternity leave.", unit: "working days" },
  "leave.miscarriage.paid_weeks": { label: "Miscarriage Leave: paid weeks", description: "Number of paid weeks granted for miscarriage leave.", unit: "weeks" },
  "leave.comp_off.validity_months": { label: "Comp-Off: validity period", description: "How long an earned comp-off day stays usable before it expires.", unit: "months" },
  "leave.comp_off.counts_against_planned_cap": { label: "Comp-Off: counts toward planned leave cap", description: "Whether using a comp-off day counts toward the monthly planned-leave cap." },
  "leave.approval.stages": {
    label: "Leave approval workflow",
    description: "Who must approve a leave application before it's granted.",
    options: [
      { value: "DEPARTMENT_HEAD", label: "Department head only (director for a department head)" },
      { value: "MANAGER_THEN_HR", label: "Department head, then HR (both required; director for a department head)" },
      { value: "HR", label: "HR only" },
    ],
  },
  "leave.birthday_bonus.days": { label: "Birthday Bonus Leave: days", description: "Bonus leave days granted around an employee's birthday.", unit: "days" },
  "leave.anniversary_bonus.days": { label: "Work Anniversary Bonus Leave: days", description: "Bonus leave days granted around an employee's work anniversary.", unit: "days" },
  "attendance.shift.start_time": { label: "Shift start time", description: "The official start time of the standard shift, in 24-hour HH:MM format." },
  "attendance.shift.end_time": { label: "Shift end time", description: "The official end time of the standard shift, in 24-hour HH:MM format." },
  "attendance.shift.grace_minutes": { label: "Late arrival grace period", description: "Minutes after shift start an employee can still punch in without being marked late.", unit: "minutes" },
  "attendance.shift.min_daily_hours": { label: "Hours before a short-hours mark", description: "Hours an employee must work in a day to avoid a short-hours mark (red day).", unit: "hours" },
  "attendance.late_escalation.free_days_per_month": { label: "Red days: free per month", description: "How many late-or-short-hours days per month carry no penalty before escalation begins.", unit: "days" },
  "attendance.late_escalation.day4_penalty": { label: "Red days: penalty on the 1st escalated day", description: "Penalty applied on the first red day after the free allowance is used up.", options: PENALTY_OPTIONS },
  "attendance.late_escalation.day5_penalty": { label: "Red days: penalty on the 2nd escalated day", description: "Penalty applied on the second red day after the free allowance is used up.", options: PENALTY_OPTIONS },
  "attendance.late_escalation.day6_plus_penalty": { label: "Red days: penalty from the 3rd escalated day onward", description: "Penalty applied on every red day after that, repeating for the rest of the month.", options: PENALTY_OPTIONS },
  "attendance.late_escalation.counts_all_red_days": { label: "Red days: count late arrival and short hours together", description: "If on, a day that's both late and short-hours still only counts as one red day toward escalation." },
  "attendance.late.cutoff_time": { label: "Late cut-off time (office staff)", description: "Arrivals after the grace time are late. This time (24-hour HH:MM) matters in two places: a person who arrives after it cannot claim a short leave that day, and, if the switch below is off, every late after it is a half day straight away.", unit: "HH:MM" },
  "attendance.late.free_minor_days": { label: "Free lates per month (office staff)", description: "The first this-many lates in a month are grace: nothing is cut. From the next late on, each one is a half day. Example: late six times with 3 free means half a day is cut for the last three only.", unit: "times/month" },
  "attendance.short_day.min_full_hours": { label: "Minimum hours for a full day", description: "Working fewer hours than this in a day is a short day: a half day, unless it is covered by a short leave.", unit: "hours" },
  "attendance.short_day.monthly_allowance": { label: "Short leaves allowed per month", description: "How many short leaves a month count as a full day. A short leave is a short day where the person left at or after the short-leave time and did not arrive after the late cut-off.", unit: "times/month" },
  "attendance.late.free_days_apply_after_cutoff": { label: "Free lates also cover arrivals after the cut-off", description: "On: the free lates count every late arrival, including after the cut-off. Off: an arrival after the cut-off is always a half day and does not use up a free late." },
  "attendance.short_leave.cutoff_time": { label: "Short leave: leave at or after", description: "On a short day, leaving at or after this time (24-hour HH:MM) and not arriving after the late cut-off counts as a full day, up to the short leaves allowed per month.", unit: "HH:MM" },
  "attendance.missing_punch_out.half_day_from": { label: "Missing punch-out is a half day from", description: "Date (YYYY-MM-DD). From this day, a day with a punch-in and no punch-out counts as a half day until the punch-out is reconciled. Blank: never." },
  "attendance.rules.effective_from": { label: "Penalty rules start from", description: "Date (YYYY-MM-DD) from which the late and short-day rules apply. Earlier days are left as they were." },
  "attendance.compliance.late_penalty_points": { label: "Compliance points: late arrival", description: "Points added to an employee's attendance compliance score for each late arrival.", unit: "points" },
  "attendance.compliance.absent_penalty_points": { label: "Compliance points: absence", description: "Points added to an employee's attendance compliance score for each unapproved absence.", unit: "points" },
  "leave.encashment.enabled": { label: "Leave encashment", description: "Off: unused leave is never paid out in cash. Turn on only if the company starts paying out leave." },
  "leave.probation.duration_months": { label: "Probation length", description: "Months a new employee stays on probation.", unit: "months" },
  "holiday.auto_seeded_years": { label: "Years with holidays pre-filled", description: "Internal record of which years already have the standard holidays added.", readOnly: true },
  "statutory.pf_wage_ceiling_monthly": { label: "PF: basic pay ceiling", description: "Basic pay above this amount pays the fixed PF cap below. At or under it, PF is 12% of basic pay.", unit: "₹/month" },
  "statutory.pf_contribution_cap_monthly": { label: "PF: monthly cap", description: "The PF amount charged when basic pay is above the ceiling. Change it here (for example 1800 to 3000); payslips follow immediately.", unit: "₹/month" },
  "payroll.overtime_hours_per_day_divisor": { label: "Overtime: hours in a pay day", description: "Overtime per hour = one day's gross pay divided by days in the month, divided by this many hours (8 is the Factory Act single rate). Overtime is paid only to employees marked eligible in Employee Master.", unit: "hours" },
  "bonus.diwali_percent": { label: "Share of salary", description: "Bonus as a fraction of the salary for the months worked (0.0833 = 8.33%). Office staff on the company payroll only. Not shown on payslips." },
  "bonus.max_months": { label: "Most months counted", description: "The bonus covers at most this many whole months, counted up to the last day of the month before Diwali. Someone who joined 4 months before is paid on 4.", unit: "months" },
  "bonus.pay_from_day": { label: "Payable from day", description: "Day of the Diwali month the bonus becomes payable.", unit: "day" },
  "bonus.pay_to_day": { label: "Payable until day", description: "Day of the Diwali month by which the bonus is paid.", unit: "day" },
  "holiday.diwali_days": { label: "Diwali: holiday days", description: "How many days the Diwali holiday runs, starting from Lakshmi Pujan. The dates are worked out every year automatically; edit them in the holiday calendar if the company decides differently.", unit: "days" },
  "statutory.esi_wage_ceiling_monthly": { label: "ESI wage ceiling", description: "Monthly gross salary below which ESI (Employee State Insurance) applies.", unit: "₹/month" },
  "ctc.basic_da_percent_of_ctc": { label: "Basic + DA share", description: "Share of annual CTC allocated to Basic pay plus Dearness Allowance.", unit: "% of CTC" },
  "ctc.hra_percent_of_basic_da": { label: "HRA share", description: "House Rent Allowance as a share of Basic + DA.", unit: "% of Basic+DA" },
  "ctc.conveyance_annual": { label: "Conveyance Allowance", description: "Fixed annual Conveyance Allowance.", unit: "₹/year" },
  "ctc.medical_annual": { label: "Medical Allowance", description: "Fixed annual Medical Allowance.", unit: "₹/year" },
  "ctc.pt_annual": { label: "Professional Tax", description: "Fixed annual Professional Tax deduction.", unit: "₹/year" },
  "ctc.pf_employee_percent_of_basic_da": { label: "Employee PF contribution", description: "Employee's Provident Fund contribution as a share of Basic + DA.", unit: "% of Basic+DA" },
  "ctc.pf_employer_percent_of_basic_da": { label: "Employer PF contribution", description: "Employer's Provident Fund contribution as a share of Basic + DA.", unit: "% of Basic+DA" },
  "ctc.gratuity_percent_of_basic_da": { label: "Gratuity", description: "Gratuity provision as a share of Basic + DA.", unit: "% of Basic+DA" },
  "ctc.esi_employee_percent_of_gross": { label: "Employee ESI contribution", description: "Employee's ESI contribution as a share of gross salary (only for employees under the ESI wage ceiling).", unit: "% of gross" },
  "ctc.esi_employer_percent_of_gross": { label: "Employer ESI contribution", description: "Employer's ESI contribution as a share of gross salary (only for employees under the ESI wage ceiling).", unit: "% of gross" },
  "statutory.missing_data_grace_period_days": { label: "Grace period for missing statutory data", description: "Days after joining before HR is alerted about missing EPF/ESI/Nomination data.", unit: "days" },
  "notice_period.manager.probation_months": { label: "Notice period: managers on probation", description: "Notice period a manager must serve while on probation.", unit: "months" },
  "notice_period.manager.confirmed_months": { label: "Notice period: confirmed managers", description: "Notice period a confirmed manager must serve.", unit: "months" },
  "notice_period.employee.probation_months": { label: "Notice period: employees on probation", description: "Notice period a non-manager employee must serve while on probation.", unit: "months" },
  "notice_period.employee.confirmed_months": { label: "Notice period: confirmed employees", description: "Notice period a confirmed non-manager employee must serve.", unit: "months" },
  "notice_period.applies_to_interns_contractors": { label: "Notice period applies to interns and contractors", description: "Whether the standard notice period requirement also applies to interns and contractors." },
  "notification.birthday.lead_days": { label: "Birthday reminders: sent before", description: "Days before an employee's birthday that a reminder notification goes out (can list more than one).", unit: "days before" },
  "notification.anniversary.lead_days": { label: "Anniversary reminders: sent before", description: "Days before a work anniversary that a reminder notification goes out (can list more than one).", unit: "days before" },
  "notification.probation_deadline.lead_days": { label: "Probation deadline reminders: sent before", description: "Days before a probation end date that a reminder notification goes out (can list more than one).", unit: "days before" },
  "notification.comp_off_expiry.lead_days": { label: "Comp-off expiry reminders: sent before", description: "Days before an earned comp-off day expires that a reminder notification goes out.", unit: "days before" },
  "notification.leave_approval_escalation.hours": { label: "Leave approval reminder", description: "Hours a leave request can sit pending before the approver gets a reminder notification.", unit: "hours" },
  "grievance.sla_days": { label: "Issue resolution: target turnaround", description: "Days HR has to resolve a raised issue before it's flagged overdue.", unit: "days" },
  // ── Added so HR can switch rules on or off and change their values ──
  "payroll.pf.enabled": { label: "Provident Fund (PF)", description: "Off: no PF is deducted on any payslip. On: basic up to the ceiling below pays the percentage, above it pays the fixed amount." },
  "statutory.esi.enabled": { label: "ESI (Employee State Insurance)", description: "Off: no ESI is deducted. On: ESI applies when the monthly gross is at or below the ceiling, at the percentage of the gross actually earned." },
  "payroll.pt.enabled": { label: "Professional Tax", description: "Off: no professional tax is deducted." },
  "payroll.pt.monthly_amount": { label: "Professional Tax: monthly amount", description: "Deducted every month in which the person is paid for at least one day.", unit: "₹/month" },
  "payroll.pt.february_amount": { label: "Professional Tax: February amount", description: "Deducted in February instead of the monthly amount (Maharashtra charges 300 in February).", unit: "₹" },
  "payroll.overtime.enabled": { label: "Overtime pay", description: "Off: no overtime is paid to anyone, even those marked eligible in Employee Master." },
  "payroll.double_shift.regular_hours": { label: "Full-day (day + night) workers: regular hours", description: "For people who work a day shift then a night shift, this many hours of the 24 are normal pay and the rest is overtime at the overtime rate.", unit: "hours" },
  "payroll.overtime.minimum_minutes": { label: "Overtime: smallest that counts", description: "Time after the working day counts as overtime only when it is more than this many minutes; then all of it counts. With 30: leaving 20 minutes late earns nothing, 40 minutes late earns 40 minutes. Applies to staff and contractors.", unit: "minutes" },
  "payroll.arrears.enabled": { label: "Arrears (weekly offs worked)", description: "On: a weekly off that someone works is kept as an arrear day and used first against days lost. Off: weekly offs worked earn nothing extra and do not cover lost days." },
  "payroll.leave_adjustment.enabled": { label: "Adjust lost days against earned leave automatically", description: "Off (recommended): earned leave is used only when leave is applied for and approved (by the person, or by HR on their behalf). Lost days that arrears do not cover are loss of pay. On: the system also takes lost days from the leave balance by itself." },
  "attendance.sandwich_rule.enabled": { label: "Weekly off / holiday sandwich rule", description: "On: a weekly off or holiday is unpaid when the person was absent the working day before and after it." },
  "attendance.contractor.diwali_min_attendance_percent": { label: "Contractors: attendance needed for Diwali pay", description: "A contract worker is paid the Diwali days only after attending at least this share of the working days of the Diwali month (Thursdays and paid holidays are not working days). Enter a fraction: 0.95 means 95%.", unit: "fraction" },
  "attendance.half_day_leave_late_cut.enabled": { label: "Half-day leave: late arrival cuts the other half", description: "On: on a half-day leave, arriving after the cut-off below (or not at all) loses the working half too." },
  "attendance.half_day_leave_late_cut.first_half_cutoff": { label: "First half off: latest arrival", description: "With the first half on leave, arriving after this time cuts the working half.", unit: "HH:MM" },
  "attendance.half_day_leave_late_cut.second_half_cutoff": { label: "Second half off: latest arrival", description: "With the second half on leave, arriving after this time cuts the working half.", unit: "HH:MM" },
  "attendance.missing_punch_in.counts_as_late": { label: "Missing punch-in counts as late", description: "On: a day with a punch-out but no punch-in is treated as arriving just after the grace time." },
  "attendance.birthday_paid_leave.enabled": { label: "Birthday is a paid day", description: "On: a birthday on which the person does not come in is a paid day (not taken from their leave balance)." },
  "attendance.class.office.start_time": { label: "Office staff: shift start", description: "24-hour time, for example 09:30.", unit: "HH:MM" },
  "attendance.class.office.end_time": { label: "Office staff: shift end", description: "24-hour time, for example 18:00.", unit: "HH:MM" },
  "attendance.class.housekeeping.start_time": { label: "Housekeeping: shift start", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.housekeeping.end_time": { label: "Housekeeping: shift end", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.operator_day.start_time": { label: "Operators, day shift: start", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.operator_day.end_time": { label: "Operators, day shift: end", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.operator_night.start_time": { label: "Operators, night shift: start", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.operator_night.end_time": { label: "Operators, night shift: end", description: "24-hour time (next morning).", unit: "HH:MM" },
  "attendance.class.contractor.start_time": { label: "Contract workers: shift start", description: "24-hour time.", unit: "HH:MM" },
  "attendance.class.contractor.end_time": { label: "Contract workers: shift end", description: "24-hour time.", unit: "HH:MM" },
  "leave.cl.enabled": { label: "Casual Leave", description: "Switch on to give casual leave and edit its values below. Off: it cannot be applied for and is not credited." },
  "leave.sl.enabled": { label: "Sick Leave", description: "Switch on to give sick leave and edit its values below." },
  "leave.el.enabled": { label: "Earned Leave", description: "Switch on to give earned leave and edit its values below." },
  "leave.comp_off.enabled": { label: "Comp-Off", description: "Switch on to allow comp-off (a day off for working a day off) and edit its values below." },
  "leave.pms.enabled": { label: "Female PMS Leave", description: "Switch on to give PMS leave and edit its values below." },
  "leave.maternity.enabled": { label: "Maternity Leave", description: "Switch on to allow maternity leave and edit its values below." },
  "leave.paternity.enabled": { label: "Paternity Leave", description: "Switch on to allow paternity leave and edit its values below." },
  "leave.miscarriage.enabled": { label: "Miscarriage Leave", description: "Switch on to allow miscarriage leave and edit its values below." },
  "leave.birthday_bonus.enabled": { label: "Birthday Bonus Leave", description: "Switch on to give bonus leave around birthdays and edit its values below." },
  "leave.anniversary_bonus.enabled": { label: "Work Anniversary Bonus Leave", description: "Switch on to give bonus leave on work anniversaries and edit its values below." },
  "notification.birthday.enabled": { label: "Birthday notifications", description: "On: HR and colleagues are told about birthdays of people on the company payroll." },
  "notification.birthday.notify_everyone": { label: "Birthday notifications: everyone", description: "On: everyone sees it on their portal. Off: only the person's own department." },
  "notification.anniversary.enabled": { label: "Work anniversary notifications", description: "On: colleagues are told about work anniversaries." },
  "holiday.auto_add.enabled": { label: "Add national holidays automatically", description: "Off: HR adds every holiday by hand in the Holiday Calendar. On: the fixed national holidays and Diwali are added for each year automatically." },
  "payroll.scope_departments": { label: "Payroll runs for these departments", description: "Department names separated by commas, exactly as in Employee Master (for example Laser, Store). Leave blank for everyone. Only these departments appear on Salary and Payroll and in payslip emails." },
  "payroll.require_confirmation": { label: "Confirm payroll before emailing payslips", description: "On: payslips can be emailed only after the person below has confirmed the month." },
  "payroll.confirmer_empno": { label: "Who confirms payroll (employee number)", description: "The employee number of the person who confirms payroll, for example Dipali Dongare (EMP006)." },
  "mail.enabled": { label: "Send emails", description: "Off: the system sends no email to candidates, employees or anyone else (they can still be shown on screen)." },
  "mail.payslips.enabled": { label: "Send payslip emails", description: "Off: payslips are never emailed (they can still be downloaded). They go out from finance@enggclusterpune.com." },
  "mail.recruitment.enabled": { label: "Send recruitment and onboarding emails", description: "Off: no forms, offers or interview requests are emailed to candidates. They go out from training@enggclusterpune.com." },
};

export function fieldMeta(key: string): PolicyFieldMeta {
  if (POLICY_FIELD_META[key]) return POLICY_FIELD_META[key];
  // Unlabelled key: show readable words, never the dotted key itself.
  const words = key.split(".").slice(-1)[0].replace(/_/g, " ");
  return { label: words.charAt(0).toUpperCase() + words.slice(1), description: "" };
}

/** Settings that only matter when another switch is on (when it is off they are greyed out). */
export const CONTROLLED_BY: Record<string, string> = {
  "statutory.esi_wage_ceiling_monthly": "statutory.esi.enabled",
  "ctc.esi_employee_percent_of_gross": "statutory.esi.enabled",
  "ctc.esi_employer_percent_of_gross": "statutory.esi.enabled",
  "statutory.pf_wage_ceiling_monthly": "payroll.pf.enabled",
  "statutory.pf_contribution_cap_monthly": "payroll.pf.enabled",
  "ctc.pf_employee_percent_of_basic_da": "payroll.pf.enabled",
  "ctc.pf_employer_percent_of_basic_da": "payroll.pf.enabled",
  "payroll.overtime_hours_per_day_divisor": "payroll.overtime.enabled",
  "payroll.double_shift.regular_hours": "payroll.overtime.enabled",
  "payroll.overtime.minimum_minutes": "payroll.overtime.enabled",
  "leave.cl.annual_days": "leave.cl.enabled",
  "leave.cl.monthly_accrual": "leave.cl.enabled",
  "leave.cl.lapse_at_year_end": "leave.cl.enabled",
  "leave.sl.annual_days": "leave.sl.enabled",
  "leave.sl.monthly_accrual": "leave.sl.enabled",
  "leave.el.annual_days": "leave.el.enabled",
  "leave.el.monthly_accrual": "leave.el.enabled",
  "leave.el.carry_forward_cap_days": "leave.el.enabled",
  "leave.el.cap_enforcement_cycle_years": "leave.el.enabled",
  "leave.comp_off.validity_months": "leave.comp_off.enabled",
  "leave.comp_off.counts_against_planned_cap": "leave.comp_off.enabled",
  "leave.pms.monthly_days": "leave.pms.enabled",
  "leave.pms.carry_forward": "leave.pms.enabled",
  "leave.maternity.paid_months": "leave.maternity.enabled",
  "leave.paternity.paid_working_days": "leave.paternity.enabled",
  "leave.miscarriage.paid_weeks": "leave.miscarriage.enabled",
  "leave.birthday_bonus.days": "leave.birthday_bonus.enabled",
  "leave.anniversary_bonus.days": "leave.anniversary_bonus.enabled",
  "payroll.pt.monthly_amount": "payroll.pt.enabled",
  "payroll.pt.february_amount": "payroll.pt.enabled",
  "ctc.pt_annual": "payroll.pt.enabled",
  "attendance.half_day_leave_late_cut.first_half_cutoff": "attendance.half_day_leave_late_cut.enabled",
  "attendance.half_day_leave_late_cut.second_half_cutoff": "attendance.half_day_leave_late_cut.enabled",
  "notification.birthday.lead_days": "notification.birthday.enabled",
  "notification.birthday.notify_everyone": "notification.birthday.enabled",
  "notification.anniversary.lead_days": "notification.anniversary.enabled",
};

/** True for the on/off switch that heads a group of settings. */
export function isSwitchKey(key: string): boolean {
  return key.endsWith(".enabled");
}
