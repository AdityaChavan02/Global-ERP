# Training, recruitment and HR: what the workbook asks for vs what the app has

Source: `ECP_HR_ERP_23.12.2026.xlsx` (12 topics). Checked against the code on 24 Dec 2026, not clicked through in a browser.

**Built** = the screen exists and covers it. **Part** = it exists but misses things. **Missing** = not there.

## 1. The map

| Workbook item | Status | Already in the app | What needs to be built |
|---|---|---|---|
| Employee Master | Built | Employee Master, Add Employee, documents, bank, PAN, UAN, probation date, exit date | Check the employment-type and shift lists match; "documents pending" report |
| Manpower Requisition | Built | Manpower Requisition: dept, role, number, reason, qualification, experience, salary range, needed-by date, duties, senior approval | Draft state; separate department head remarks; vacancy summary (screened, interviewed, selected, offered, joined) |
| Candidate details and offer | Part | Recruitment Tracker, stages, CV, offer letter and acceptance, onboarding | Source list: add ApnaHire, Website; Employee ID and HR remarks on the candidate; offer declined / joining deferred |
| Interview evaluation | Built | Interview rounds, panel, feedback form (10 criteria, rating, recommendation) | Only if ECP wants exactly its 5 criteria |
| Interview candidate form | Part | Interview Application Form (public link) | Father/guardian name, gender, declaration and signature; HR, Dept Head and Director remarks with status |
| Performance review | Part | Review cycle: self, department head, HR, finance, director; improvement plan; monthly manager ratings | **KRA / KPI master with weightage (missing)**; monthly / quarterly / half-yearly cycles; development action items with owner and date; final outcome |
| Probation review | Part | Probation end date; "ending soon" on HR Dashboard | Review form, reminder, confirm / extend decision |
| Training need (TNA) | Part | Training requests with senior approval | Area, reason, current level, priority, type (add OJT, Online), date, duration, cost, expected outcome, HOD + HR approval, TNA ID |
| Training plan and feedback | Built | Calendar, assign people, trainer, venue, cost, score, certificate, feedback, effectiveness | Next review date |
| Training attendance | Part | Attendance per person per training | Per-session sheet (date, time, present/absent, signature), totals, attendance %, trainer remarks, approval |
| Skill matrix | Part | Skill list, required and current level (0-5) per person, gap list | Skills grouped by department (load the 4 lists); names for levels 1-5; a printable matrix |
| Competency assessment | Part | Current level and who rated it | **History** (today the old rating is overwritten); department head approval, employee confirmation, HR check; six-monthly review reminder |
| Exit interview | Built | Exit case, interview link: reasons, rating, would rejoin, would recommend | The yes/no questions (salary, environment, training); eligible for rehire |
| Employee handover | Part | Exit handover and checklist: tasks, projects, documents, access, assets, department and finance clearance | "Handover to" person, customer/supplier follow-ups, receiving employee's sign-off |
| Organisation chart | **Missing** | Reporting manager and departments are stored | A chart screen (company and by department). The two sheets are empty |
| HR reports and dashboard | Part | HR Dashboard, HR Reports, Audit Log, attendance / leave / payroll exports | Recruitment funnel, attrition, probation due, training report, documents pending, monthly MIS |

## 2. How to build it

One app, one employee record, one login. Training gets **its own icon in the black sidebar**, not a second product.

- **Training space menu:** Overview, Training needs, Calendar, Attendance, Skill matrix, Competency reviews, Reports.
- **Access:** the existing `training` permission, given automatically to the training department. Training leaves the HR menu. Everyone keeps "My Trainings"; heads rate their own people.
- **Recruitment, exit, performance:** stay in HR and gain the missing fields. No new systems.
- **New data needed:** skill-to-department link, rating history, session attendance, KRA/KPI tables, extra training-request fields. Everything else extends existing records. The org chart needs no new data.

## 3. Suggested order

1. Training space and access (move what exists).
2. Skill matrix and competency history (the workbook is most detailed here).
3. Training needs and attendance sheets.
4. Recruitment and interview form fields.
5. Exit and handover gaps.
6. Organisation chart.
7. KRA / KPI appraisal (needs ECP's KRA list; the sheet says "will provide KRA").
8. Reports.

## 4. Staff and outside students (decided 24 Dec: both)

**What the master plan says:** Training/Learning is its own system, separate from HRMS (section 1.1). That matches the separate sidebar space. It also says it comes **after** HR is complete (section 0.4), so starting now changes the plan and needs the owner's yes.

**One rule whatever the choice:** a student is never an employee. Students get their own records, so they can never reach salaries, attendance or HR screens.

| Option | What it includes | Effect |
|---|---|---|
| **A. Student register (recommended)** | Courses, batches, student records, attendance, marks, certificates, placement. Training staff enter everything. No student logins | Smallest build; covers the sheet's batch and placement items |
| B. Register plus student portal | A, plus students sign in to see timetable, attendance, marks and certificates | New kind of login and its security; consent flows |
| C. Full learning system | B, plus online lessons, tests, fees and receipts | Much the largest; fees add GST and payment handling |

A can grow into B and C without rework.

**Under-18 students:** if any course takes them, India's data law needs a parent or guardian's verifiable consent, with no tracking or AI for them (compliance register R4). Ask for date of birth at admission. A lawyer should confirm.

**Order under option A:** training space and access, staff skill matrix, staff training needs and attendance, then courses and batches, student admission and attendance, marks and certificates, placement. Recruitment, exit, org chart and KRA/KPI follow as above.

## 5. To decide

1. Decided 24 Dec: student register kept by the training office, and every student has a sign-in. Still open: are any students under 18?
2. Do students pay fees that should be recorded in the app?
3. The app has one department "Training & HR". Who gets the Training space, and does HR still see it?
4. Who approves a training need: department head then HR, as the sheet says, or also senior management?
5. Who rates skills: the department head, the trainer, or HR?
6. The KRA / KPI list per role.

## 6. Built 24 Dec: student register (published 24 Dec)

**Records:** Student → Enrolment ← Batch ← Course. Attendance is one mark per student, batch and day.

```mermaid
erDiagram
  Course ||--o{ CourseBatch : runs
  CourseBatch ||--o{ Enrolment : has
  Student ||--o{ Enrolment : joins
  CourseBatch ||--o{ StudentAttendance : records
  Student ||--o{ StudentAttendance : has
```

**Flow:** training office adds the student → (under 18: guardian and consent) → turns on sign-in and hands over a starting PIN → adds to a batch → marks attendance → enters marks → marks completed → issues certificate → records placement. The student signs in at `/student`, chooses their own PIN and sees only their own record.

**Access:** staff whose department includes "Training", plus anyone given the Training module in Access & Roles. A student sign-in opens no staff page.

**Personal data:** Aadhaar, PAN and bank details are optional, never in lists and masked on the student's page. A lawyer should confirm the consent wording before real students are added.

**Not built yet:** fees, training needs, and the other items in section 3.

## 7. Built 24 Dec: staff skill matrix (published 24 Dec)

Training → Skill matrix. The four department skill lists from the workbook load with one button; levels are named 1 to 5; the table shows current against required level, marks gaps, flags ratings older than six months and downloads for Excel. Every rating is now kept (`hr_skill_ratings`), not overwritten. "CNC Programming" and "Quality Inspection" carry the department name in the second list that has them.

Waiting on question 5 (who rates skills): department head approval, employee confirmation and HR check.


## 8. The rest of the workbook (built 24 Dec 2026, not yet published)

One form system (`hr_forms` table, `services/hrFormDefs.ts`) covers: training needs, attendance sheets, student fees,
KRA / KPI master, KRA appraisals, probation reviews, candidate reviews, handover forms and exit interview notes.
Added with it: organisation chart, HR monthly MIS (with downloads), and the ApnaHire and Website sources.

**Admin and HR only** until the owner releases them (`rag_backend/src/utils/preview.ts`, `hrOnly`); meanwhile HR
fills the employee's and manager's steps. Added after: morning reminders (probation within 15 days, skill ratings
older than six months), and two MIS tables (vacancy summary, training history from approved sheets).

The manpower requisition now has a Draft state and department head remarks (also admin and HR only). Approval steps are our reading of
the sheets and need ECP's confirmation.

**Added 2026-12-24:** each form gets its own number and a printable copy with signature lines. A probation decision
updates the employee (confirmed, or the new probation date). An approved handover ticks the exit case. Approved
attendance sheets reach the employee's training record only once the features are released. Employment types now
include Fixed-term and Trainee (treated like regular staff in payroll).
