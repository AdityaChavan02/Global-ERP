# Open decisions, features left, and sidebar options (written 2026-11-25)

Written after the Access & Roles, HR Dashboard, exit, My HR and leave-flow work, tested against a copy of the factory database taken on 2026-11-25. Everything below marked "decision" is for the owner; the rest is work I can do.

## 1. What was tested, and how

Four scripts in `scripts/` sign in as real people against the running app and a **copy** of the database (they put back everything they change). All pass on the final build.

| Script | Checks | Result |
|---|---|---|
| `e2e-rbac.js` | what each person holds matches what the server allows, for 21 modules and 6 people; view vs edit; edit for "people below"; "none"; role template; department template; only the access administrator can change access; audit trail | 158 / 158 |
| `e2e-leave-flow.js` | apply, head approves, then HR approves; who can and cannot decide; days reserved then used once; rejection gives the day back; who is told | 21 / 21 |
| `e2e-exit.js` | all five exit forms save and read back; settlement and no-dues kept to their own modules; amount not sent to HR | 16 / 16 |
| `e2e-notifications.js` | requisition, issue and training reach the right people | 13 / 13 |

A browser (headless Chrome) was driven as Dipali, Manisha, Pravin, an employee and Rajesh across about 50 screens; none showed an error except as listed below.

**Not tested:** the late-stay request, appraisal and induction notifications; the attendance-correction flow from head to HR; that an approved leave refreshes the person's payslip (the code is now in place but I did not watch a payslip change); sending real email; the real eSSL device (switched off in the local copy); the screens on a phone.

## 2. Faults found and fixed today

1. **Leave:** the line that tells the department head about a new leave application, the line that asks HR after the head approves, the line that tells the person their leave moved on, and the lines that refresh payroll after final approval were all swallowed into a comment, so none of them ran. Restored. The same breakage was found and fixed in the exit page (a link such as `?emp=EMP008` did nothing). A scan of the whole code base found no others.
2. **Raising an issue returned an error** whenever the shared login `hr@erp.local` existed, because it has no employee record. Fixed; and issues now go to whoever holds Issue Management.
3. **Exit forms could not be opened for anyone without an exit case yet.** Fixed.
4. **My HR Dashboard showed made-up numbers** (98% attendance, 40 leave days across four leave types, an invented salary chart) to every employee. Rebuilt from the person's own records.
5. **Company Settings and Contractors ignored the module** and still required the Admin or Director role. Fixed.
6. **Management Insights ignored its module.** Fixed; senior management can act in it.
7. **The final settlement amount was sent to HR in a notification.** Now only to finance. The No Dues slice is now held by its own module like the settlement.
8. **A person could open an HR page they hold no module for by typing its address.** They now see "You do not have access".
9. Notifications to "HR" were sent to everyone in the HR department, including department heads for some flows. They now go to whoever holds the module for everyone.
10. The Reimbursement page still called the removed projects endpoint.

## 3. Decisions needed from you

| # | Decision | My recommendation |
|---|---|---|
| 1 | **Leave approval order in Policy Configuration.** The factory database says "department head only". You said head, then HR. I set head then HR on the local copy only. | Set `MANAGER_THEN_HR` on the factory. |
| 2 | **Pravin's double-shift overtime:** Aug 22,406 / Sep 14,903 / Oct 24,926 (his August and September payslips were set by hand without it). | Tell me which months should carry it. |
| 3 | **Free lates after 10:00:** keep the switch or turn it off. | As you decide. |
| 4 | **Leave sheet review** (Gauri Karve, October). | Send the figure you expect. |
| 5 | **Settings that are saved but do nothing yet:** notice period, maternity, paternity, miscarriage paid time, annual days for each leave kind, birthday and anniversary bonus days, probation reminder, approval escalation hours. | Give me the rule for each, or remove the setting. |
| 6 | **Salary-structure convention for new hires** (existing structures: gross equals CTC with HRA 40% of basic; the offer split gives a lower gross). | Pick one. |
| 7 | **PF on the basic actually earned after loss of pay, or on the full basic.** | Confirm. |
| 8 | **Salary quotes by HR** under the finance-only rule: should the quote move to finance? | Move it. |
| 9 | **Bank details:** HR needs them at onboarding. Hide from HR afterwards? | Hide after onboarding. |
| 10 | **October payslips already mailed that now differ** (Pravin, Dipali, Tushar). | Decide whether to re-send. |
| 11 | **HA attendance code** (half day, or leave taken from the earned balance). | You said you will confirm. |
| 12 | **Senior management logins:** Rajesh exists; Sagar Shinde does not. | Tell me to create it. |
| 13 | **Contract-worker pay slips:** 48 of the 101 stored contract slips (Sep 25, Oct 23) are full loss of pay with no punches. Of the 23 in October, 4 have exited and 3 have no biometric enrolment; none has a joining date. | Do not generate slips for contract workers with no attendance in the month. |
| 14 | **Punches waiting for an owner** (not in Employee Master): code 46 (76 punches since 6 Oct, Subhash Kamble), codes 124, 125, 126, 127 (62 punches since 14 Nov), codes 224, 225, 226 (82 in August), code 45 (3 in September). | Send me the names and I add them. |
| 15 | **Performance Reviews routes** use the old role rule, not the Performance module. Heads get it by default; changing the module will not change who can write reviews. | I align them with the module. |
| 16 | **Hosting, domain, name and legal review** (from the web-product process). | See `WEB-PRODUCT-PROCESS.md` Phase 0. |

## 4. Features left

- Real-time refresh on every screen from the server (the dashboard and My HR read fresh each time the page opens; a few screens poll; none push).
- Late-stay approvals and the induction and appraisal notifications need an end-to-end test like the leave one.
- Attendance-correction flow (head raises with a reason, HR approves, only then attendance changes) needs an end-to-end test.
- Old unit tests that describe rules since changed (see section 5).
- Employee Master filter checks, Add Employee for each employment type, and the offer and onboarding approval click-through.
- Policy settings for notice period, leave kinds and escalation (decision 5).
- Phase 1 of going online: HTTPS, secrets out of `docker-compose.yml` (the database password and signing secret are written there), login throttling, a database role that cannot bypass row-level security (the backend logs that it is not set).
- Site Agent for the eSSL device, desktop app and phone app.

## 5. Old unit tests (`npx vitest run tests/hrms` on a clean schema-only database)

Before I updated three tests: 346 pass, 34 fail, 26 skipped.

- **Belong to removed modules:** rlsProjectPolicies, financeInvoice, pmgBillingRls. Delete them.
- **Need a database role that is not set up here:** offerLetterRls, rlsClient.
- **Describe rules the owner has since changed:** attendance penalties (free lates), biometric punch pairing, leave accrual and approval (earned leave only; head then HR), comp-off, exit settlement figures, policy config key shape. These need rewriting to the new rules.
- **Fixed today:** areaAccess (new grant format), employeeMaster (PAN shown to HR; a second exit answers 200).
- **Already failing before this work (4 Nov):** two rbac and two departmentBoundary tests about an HR role placed in the Admin department.
- Two tests need HR users to exist in the database to pass: grievance, statutoryDataCheck.

## 6. Sidebar options (no change made)

Today: three black-rail spaces (Home, HR, My HR). The HR panel has 7 flat items and 5 collapsed groups holding 26 more (Hiring 9, Pay and Leave 4, People Services 3, Separation 6, Setup 4). My HR has 13 items.

| Option | Black rail | What moves | How it looks | Good | Not so good |
|---|---|---|---|---|---|
| **A. Split HR into five rails** | Home, People, Hiring, Growth, Pay, Setup, My HR | People: Employee Master, Attendance, Leave, Documents, Issues, Exit (all six exit pages as one "Exit" item with tabs). Hiring: Requisitions, Recruitment, Onboarding, Salary Decisions. Growth: Training, Induction, Performance, Team Reviews, Late-Stay, Uniform/Shoes/IDs. Pay: Payroll, Advances, Reimbursements. Setup: Policy, Company Policies, Contractors, Company Settings, Access, Reports | Each rail opens a panel of 4 to 6 items, no groups to open | Shortest lists; matches how HR thinks; Training has its own home | Seven icons; people who hold few modules see only a few rails |
| **B. One HR rail, fewer groups** | Home, HR, My HR (as now) | The 6 exit pages become one "Exit" item with tabs; Training, Induction, Performance and Late-Stay join Hiring as "People development"; HR Reports leaves the list (it is in the dashboard) | HR panel: 5 flat items and 4 groups | No new rail to learn | Groups still need opening |
| **C. Daily and occasional** | Home, HR, My HR | The panel shows only what the person holds. Top: the five daily items (Dashboard, Employee Master, Attendance, Leave, approvals inbox). Below, one "More" group per area, closed by default and remembered | Short list for most people; senior and finance people open "More" | Least change; works for every access level | "More" can hide things people need weekly |
| **D. Compliance rail** | A, plus Compliance | Compliance rail holds Policies and acknowledgements, Uniform/Shoes/IDs, Statutory data checks, Documents, Reports | Everything an auditor asks for in one place | Good for selling to firms that audit | Needs the statutory checks screen, which does not exist yet |

Recommendation: **A**, with the exit pages folded into one item. It is the largest change but gives the shortest lists and a natural place for Training and Compliance.

## 7. How access works now (added 2026-11-27)

Access is built in three layers. The server is the authority; the sidebar only follows what the server says.

1. **Role** (Junior / Manager / Senior manager / Senior management or Director) gives a small base. Junior holds nothing beyond My HR. A department head holds Employee Master (view), Attendance (view, below), and Performance, Induction, Uniform/Shoes/IDs and Manpower (edit, for the people below).
2. **Packs**, chosen per person in Access & Roles, any number at once:
   - **HR**: the people side (employees, attendance, leave, recruitment, onboarding, training, documents, exit, contractors, reports). No payroll, no final settlement, no Company Settings, no Access & Roles, no Management Insights, no company-wide Audit Log.
   - **Finance & compliance**: payroll, final settlement, salary decisions, no-dues.
   - **Admin**: Company Settings, policies, contractors, Access & Roles, the company-wide Audit Log.
   - Dipali holds all three; Manisha holds HR only. A Director also holds the Admin pack.
3. **Department templates and a person's own settings** on top. A person's own setting wins, module by module, including "none" to take something away.

Sensitive modules (payroll, final settlement, salary decisions, Access & Roles, Audit Log) are never in the Junior or Manager base.

The shared department logins (hr@, accounts@, finance@, admin@, and so on) were deleted on 2026-11-27. Only real people, the Director login and Rajesh remain.

### Found and fixed while testing as each person
- The sidebar could stay stale on first load for a person whose modules had just been fetched; it now redraws after the fetch.
- **The company Audit Log could be read by any signed-in employee** (the database policy that was meant to limit it is not switched on, and the app connects with a role that bypasses it). It is now limited in the server: whoever holds the Audit Log module reads everything; everyone else reads only what they did and what concerns them or the people below them.

### Still open
- The database row-level policies are not enforced for the app's connection. Anything that relied on them alone should be treated as unprotected until the app connects with a non-superuser role (see the security hardening item in the plan).
- Newer joiners (for example those who joined July 2026) show a zero earned-leave balance. Decide whether earned leave accrues from the joining date or after probation.

## 8. Rulings of 2026-11-27 (applied)

- **Pravin Guthe (EMP001):** single shift, no overtime. **Lates:** first 3 a month free, including after 10:00; from the 4th each costs half a day (already the behaviour).
- **PF** is on the full basic before loss of pay; loss of pay is deducted afterwards. New-hire structures checked: PF 12% of basic with the 1,800 monthly cap above the 15,000 basic ceiling; ESI only when monthly gross is 21,000 or less.
- **Contract workers get no payslips.** 101 stored contract slips were deleted (rows saved in `backups/contract-payslips-2026-11-27.csv`, git-ignored). Generation was already refused.
- **Earned leave** starts one year after joining and not before probation ends, then 1 a month. Balances already accrued before this rule (Amol Thakar, Jayashree Hande, Roshan Rathod, Rajpal Manohar) were left as they are.
- **Settings that did nothing** (leave days per type, bonus days, maternity/paternity, notice period, reminders) are hidden from Policy Configuration until their rules are built.
- **Bank details** are seen by HR (onboarding), finance (payroll), the Director and the person themselves; removed from every other Employee Master response and ignored on save.
- **Director:** one shared login that asks for the person's name at sign-in; the name travels in the session and appears on every audit row ("Name (Director)"). The Director's menu is Insights, People, Decisions, Reports, Inbox.
- **Left as is by decision:** Gauri Karve's October sheet (parked), October mailed payslips (tests, not re-sent).
