# HR module - master requirements and implementation plan

Single source of truth for the HR / My-HR build-out requested 2026-09-04.
Nothing here is built yet. We work through it one feature (or one related
set) at a time; each feature has a checklist so we can see the flow is
being followed.

## Quality bar (applies to every feature)

- [ ] Feature-complete against the requirement below, not a stub
- [ ] Uses the design system - tokens, `ui/*` primitives, the shared table
      component (F0.1), the shared right-drawer (F0.3), the icon vocabulary
- [ ] Connected and automated - real backend, real data, no mock rows;
      values that can be derived are derived (working days, LOP, balances,
      compliance %), not typed
- [ ] Wired to the right data points - the input fields, list tables and
      dataset tables that the value flows to/from, both directions
- [ ] Low friction - fewest correct clicks; prefill from what we already
      know (EMPNO -> name, department, manager, ...)
- [ ] Verified - `tsc` (FE + BE), `vite build`, `eslint` no regression,
      flow tests where a flow changed, and a manual walk of the happy path

Legend for "State": **NONE** (not built) / **SCAFFOLD** (screen + model
exist, behaviour missing) / **PARTIAL** (works, gaps listed) / **DONE**.

---

## F0. Cross-cutting foundations - do these first

Most of the per-screen UI asks disappear once these land.

### F0.1 One table / list design system  - State: PARTIAL (component shipped; per-screen migrations happen inside each screen's own phase)
The req: every table across the product looks and behaves the same;
white card body, header row and group-divider rows the only tinted parts;
borders unchanged; header text on **one line**, column content justified so
each header reads in one line (payroll screenshot); every cell editable in
place where it makes sense; one action-icon vocabulary (trash red, tick
green, eye = preview, download, three-dot = more, paper-plane = send),
always borderless.

- [x] `ui/data-table.tsx` - columns (key, header, width, align, render,
      editable), rows, `onCellCommit`, `groupBy`, `getRowActions`
- [x] `ui/row-actions.tsx` - the icon set, one component
- [x] Header: `white-space: nowrap`, auto/again-fit width, `text-label`
      weight per the reference; content justified to the header
- [x] Inline edit: bare field, empty shows a muted `-`; commit -> PATCH ->
      optimistic (reverts on rejection) -> audit-log row -> propagates.
      Proven end to end on `EmployeeMasterList` (Designation is editable,
      commits through `updateEmployee` -> `AuditService.logAction`, which
      already writes the audit row; F0.5 widens that schema later, no
      change needed here). Row actions (Salary / Edit / Delete) also
      migrated to `RowActions`.
- [ ] Migrate the rest, one PR each, done alongside that screen's own
      feature work rather than pre-emptively: Payroll (F1), Reimbursements
      (F2), Leave HR (F4), Attendance HR (F5), Documents (F6), Issues (F7),
      IT Assets (F8), Onboarding records (F9), Exit (F12), plus the
      already-shipped task list / board (T1/T2 touch it first)

### F0.2 Theme: white surfaces + white shadow  - State: PARTIAL (tokens shipped; route walk pending on preview)
- [x] `--card` and the navbar surface -> pure white (`#ffffff`); sidebar
      already near-white, align them (`--sidebar` -> `#ffffff`, navbar
      follows `bg-card`)
- [x] Replace the grey `--shadow-*` with a light "extended white" lift
      (soft, wide, low-opacity light shadow + hairline ring) so white cards
      still separate from the white canvas (`--shadow-flat` / `-raised` /
      `-glass` in `aesthetic.css`)
- [x] Keep `--border` as-is
- [x] Table header + group-divider rows keep a faint tint (`--table-header`
      unchanged)
- [ ] QA both themes, all dashboards (this is the risky one - do a full
      route walk) - do this on the Pages preview before merge

### F0.3 Right drawers - shared, full height, resizable  - State: PARTIAL
`ui/dialog.tsx` drawer mode + `resizable` exists. The req: every right
drawer is full viewport height and drag-resizable from its left border;
all previews / reviews (onboarding forms, offer letter, agreements, exit
forms, issue detail, leave approval, asset detail) use it.
- [x] Drawer variant defaults to `inset-y-0` full height - already true in
      `DialogContent` for every non-`centered` usage, no change needed
- [ ] Every drawer passes `resizable` - added to the document-preview
      drawers that exist today and are not about to be redesigned by a
      later phase: `OfferLetterOutput`, `RelievingOutput`,
      `SubmissionDetailDrawer`. The rest (onboarding forms, agreements,
      exit forms, issue detail, leave approval, asset detail) either don't
      have a single preview drawer yet or are about to be rebuilt by their
      own requirement (F3.5, F7, F8, F9, F11, F12) - `resizable` goes on
      then, not pre-emptively on a shape that is about to change
- [x] Retire `ResizableDrawer` and the bespoke preview modals onto it -
      `EmployeeProfileDrawer` migrated. `TaskDrawer` (the other consumer)
      is deliberately left alone: T1/T2 in `tasks-followups.md` are about
      to edit that same file for the group-by rework, and migrating the
      drawer shell first would just mean redoing it under that diff

### F0.4 Notification panel -> popover; new Inbox page  - State: DONE
- [x] Notification panel: `Popover` not drawer, ~50% shorter, ~25%
      narrower, rounded, anchored just below the navbar with a small gap;
      per-category colour; global search dropdown uses the same top offset.
      `NotificationBell.tsx` swapped `Dialog`/`DialogContent` for
      `Popover`/`PopoverContent` (`w-80`, was `defaultWidth 420` - about
      24% narrower; list area `max-h-[35vh]`, was `max-h-[70vh]`;
      `rounded-card` + `shadow-overlay`). `sideOffset={8}` matches
      `GlobalSearch`'s popover exactly, so both open at the same gap below
      the navbar. Per-category accent (amber/blue/violet/teal, "system"
      grey substituted with `text-muted-foreground` since the gray/slate/
      zinc ramps are banned in src/app) as a coloured left rule + icon
      tint + unread-dot colour, in new shared
      `utils/notificationCategoryMeta.ts` (also used by `/inbox`, so the
      two never drift).
- [x] **Inbox page** at `/inbox`, nav item directly under "Dashboard" (with
      Audit Log - F0.5 - right after it). Outlook split: left = every
      notification, categorised (All, Approvals, Tasks, Mentions,
      Reminders, Issues, System - "Issues" is a display-only regroup of
      grievance-linked notifications, not a new value in the shared
      `NotificationCategory` type); right = the selected item's title,
      category, timestamp, full body, and inline actions - Approve/Reject
      when `quickDecidable`, Open (via the existing `notificationHref`
      map), Reply in chat (prefills a channel message quoting the item,
      same pattern `NotificationBell`'s "mention in chat" already used),
      Mark read/unread. Selecting an unread item marks it read.
- [x] Backend: `GET /notifications` gains a `limit` param (service already
      supported it, just wasn't wired to the controller/frontend), capped
      at 300 server-side, so `/inbox` can request a full page in one call
      instead of the popover's small default. No new "thread/detail" model
      was needed - `HrmsNotification.body` already carries a real per-type
      summary (every `NotificationService.send()` call site writes one),
      so the existing row is the detail; a genuinely polymorphic "fetch
      the full underlying record" view per notification type would be a
      much larger, open-ended change and isn't what's blocking the Outlook
      split from working today.

### F0.5 Comprehensive audit log  - State: DONE (schema/RLS/screen shipped; capture swept across the employee-linked mutations in PR #115)
Every field change on any employee-linked entity is logged; visibility is
bottom-to-top (employee sees own, manager sees reports, senior manager /
dept head sees the sub-tree, CEO sees all); dedicated search screen with
every filter + CSV/XLSX export. Full spec in
`docs/reference/hr-flow-ux-batch-plan.md` section E - carry it here.
- [x] Schema: `targetEmpno`, `entityType`, `entityId`, `fieldName` added to
      `AuditLog` (`ipAddress` already existed); index `(targetEmpno,
      createdAt)`. Prod migration `20260904175550_audit_log_scope_columns`
      applied by hand (RUNBOOK section 5); backup
      `globalerp_public_20260904_181030.dump`.
- [x] Visibility: implemented as **RLS**, not a controller-side query - the
      `audit_logs` table already had a live `audit_logs_select` policy
      (`is_admin() OR is_hr()`, cluster 4 in `prisma/rls/config.ts`), so
      widening that policy is the correct place, matching how this table's
      access control already works today. New `rls.audit_visible(target_empno)`
      helper (`prisma/rls/helpers.sql`): self, or a recursive walk up
      `Employee.reportingManagerId` (any depth - a manager and a senior
      manager/dept head both resolve to "is caller an ancestor of the
      target", the spec's two tiers collapse into one rule), or
      HR/ADMIN/CEO. `SECURITY DEFINER` so the `Employee` walk is not
      itself RLS-filtered, matching the existing helper convention
      (`rls.design_sub()` etc). Verified against the scratch DB: the
      function returns the right boolean for self/manager/unrelated/admin/
      null-target, and a real `SELECT ... FROM audit_logs` as the
      non-superuser `erp_app` role with a manager's claims returns only
      that manager's own + their reports' rows. `generate.ts --check`
      green (95 rules == 95 tables), applied to prod via `RLS_apply.sql`
      in the same migration.
- [x] `/audit` screen: `AuditLogsViewer.tsx` rebuilt (also used embedded,
      narrowed to one department, inside `ExportDashboard`) + new
      `AuditPage.tsx` at nav item "Audit Log" / route `/audit` (placed
      under Dashboard - F0.4's Inbox will join it there later). Filters:
      free-text `q`, actor, employee (`targetEmpno`), department, module,
      entity type, field, action, date range. Pagination (50/page,
      prev/next). CSV export (`GET /api/audit-logs/export.csv`, same
      filters, up to 5000 rows) - XLSX not built, CSV opens in Excel fine
      and every other export in the app is CSV-only too. The free-text
      filter searches the row's own metadata (action/module/field/entity/
      record/actor), not deep JSON diff content - full previousValue/
      newValue text search needs raw SQL against the RLS-wrapped client,
      deferred rather than shipped half-verified.
- [x] Capture: `updateEmployee` proved the path; PR #115 (C5) then swept
      the rest of the employee-linked mutations -
      `targetEmpno`/`entityType`/`entityId` (and `fieldName` where it
      applies) on: leave apply + probation-expiry, comp-off request,
      grievance submit/assign/status, employee-document upload/delete,
      salary-structure create, attendance punch in/out, approval-workflow
      approve/reject (-> the applicant + the underlying entity), policy
      acknowledgment, employee approve/exit/reveal-PII, biometric remap,
      login. Left out by design (not single-employee entities): biometric
      device/reconcile, HR-document fan-out, hiring-pipeline candidate
      steps, org-wide CSV export, PMG project rows.

### F0.6 Idle timeout  - State: DONE
After N hours of no interaction, warn (toast + Web Notification) with
"Stay signed in"; on first login ask preferred active window (1h or 3h
only). `useIdleTimeout` hook + `AppShell` provider.
- [x] `Frontend/src/app/hooks/useIdleTimeout.ts` - tracks last activity
      (mouse/key/wheel/touch listeners), flips a `warning` flag once the
      configured window elapses with none, calls `onExpire` after a 60s
      grace period if not dismissed
- [x] First run (no window saved on this device): a non-dismissible
      centered dialog asking 1h or 3h, stored in `localStorage` - a
      per-device UI preference, not an account setting, so no schema
      column was added for it
- [x] Warning: a fixed-position card (bottom-right, `shadow-overlay`) with
      "Stay signed in", plus a Web Notification (`Notification.permission
      === "granted"`, reusing the same permission-prompt pattern
      `NotificationBell` already had for desktop alerts)
- [x] "Stay signed in" resets the idle timer and pings `POST /refresh`
      (the same endpoint the API client already uses to rotate the access
      token) to actually extend the session, not just the client-side
      clock
- [x] Expiry: `POST /logout` (best-effort - a failed call never blocks
      the redirect) then the existing client-side `logout()` helper, same
      as the manual sign-out path
- [x] `IdleTimeoutProvider` mounted once in `AppShell`

### F0.7 Company-format document generator  - State: DONE (engine shipped; consumed by F2's Monthly Expense Sheet template and F9's `formPdf.ts` capture path; exit docs deliberately kept on their `buildXDoc` builders - see F12)
One engine that takes structured data + a template id and renders the
exact company-format document (logo, address block, the organization blue, aligned
tables) for **preview + download**, HR side and employee/candidate side.
Templates needed: reimbursement expense sheet, ESI form 1, EPF form 11,
nomination form 2, exit checklist, exit interview, handover, no-dues,
full-and-final. Study each source doc in `docs/reference/hr-forms/`,
derive the exact fields, generate the input UI, map UI -> template slot.
- [x] `Frontend/src/app/lib/docTemplates/` - `registry.ts` (`DOC_TEMPLATES`,
      now carrying F2's reimbursement expense sheet; F9 uses the capture
      engine directly, not a letterhead template),
      `companyInfo.ts` (name/GSTIN/address, sourced from the address block
      already drawn into the real offer-letter PDF - the one place this
      data existed before; CIN still unknown, left blank rather than
      guessed), `companyDocLayout.tsx` (`CompanyDocPage` letterhead +
      `SignatureRow`), `render.tsx` (`renderCompanyDoc(templateId, data)`
      -> the document's JSX), `pdf.ts` (`exportPagesToPdf` -> paginated PDF
      blob/base64, `downloadBlob`, `uploadCompanyDoc`)
- [x] Signature areas: `SignatureRow` renders a filled line (typed name +
      timestamp) when a signature has `signedName`, a blank wet-signature
      line otherwise
- [x] Store the generated PDF: `uploadCompanyDoc()` posts to the existing
      `POST /api/storage/upload` (Supabase, already unauthenticated for the
      candidate-facing flows) and returns the public URL; linking that URL
      to the owning record is each template's own job when it lands
- [x] Proven against a real flow, not a stub: `OfferLetterOutput`'s
      email-attachment path (`handleSendEmail`) used to inline this exact
      capture -> A4-slice -> base64 pipeline; it now calls the shared
      `exportPagesToPdf`, so the engine is doing real work today, not
      waiting for a first template

### F0.8 Supabase storage - asset bucket  - State: DONE (F8 shipped the upload UI + `photoUrl`/`serialPlateUrl` columns that consume this bucket)
- [x] New private bucket `assets` (separate from the public
      `documents-received-via-form` bucket the department-forms flow
      uses) - `rag_backend/src/config/assetStorage.ts`:
      `uploadAssetImage`, `getSignedAssetUrl`, `deleteAssetImage`, an
      idempotent `ensureBucket()`. Routes `POST /api/assets/storage/upload`
      + `GET /api/assets/storage/signed-url` (any authenticated employee,
      not HR-only - F8 lets an employee attach a photo when raising an
      asset issue, not just HR at issuance time).
- [x] Signed-URL read: verified end to end against the real prod Supabase
      project (not a mock) - created the bucket, uploaded a test object,
      fetched it via a signed URL (content matched), confirmed the same
      object returns 400 over the *unsigned* public-object URL (the
      bucket is genuinely private), then deleted the test object. Prod
      now has an empty `assets` bucket ready for F8.
- [x] Link each file to the `ITAssetDetail` row: F8 added `photoUrl` /
      `serialPlateUrl` (migration `20260905093113_asset_health`) plus the
      photo-upload controls in `ITAssetsHrms` (My IT Assets self-service
      and the HR asset register drawer), which write to this bucket via
      `POST /api/assets/detail/:id/photo`.

---

## F1. Salary and Payroll  - State: DONE (LOP autofill scoped to what attendance actually tracks - see below)

Req: strip the screen to essentials, automate working days, autofill LOP
from attendance.

- [x] Remove the **Automated (From CTC) / Manual (Custom)** toggle - keep
      only the automated path. The whole Manual tab (a dozen+ hand-typed
      earnings/deductions/YTD fields) is deleted, not hidden.
- [x] Remove the **Month / Year / Working Days** inputs from the UI - the
      screen no longer has a Tabs wrapper at all; it always shows the
      current month.
- [x] Backend computes the working-days figure for the **current month**
      for every employee: Feb = 29 in a leap year else 28; other months
      30 or 31 as per the month. New `GET /payslips/current-period`
      (`payslipController.getCurrentPayPeriod`) - `new Date(year, month,
      0).getDate()`, verified against Feb 2024 (29), Feb 2025 (28), and a
      30- and 31-day month.
- [x] Screen keeps: heading + subtitle, the employee table, **Generate
      All Payslips** button (restyled - `shadow-raised`, a money icon),
      **View History** button.
- [x] **LOP Days** column: editable, prefilled from that employee's
      attendance for the month. Scoped to what the attendance system
      actually tracks today: `AttendanceRecord.penalty` (FULL_DAY = 1 LOP
      day, HALF_DAY = 0.5), which is a real, already-computed late/
      short-hours escalation (`attendance.service.ts`), verified end to
      end against the scratch DB (inserted a FULL_DAY + a HALF_DAY row,
      confirmed the aggregation returns 1.5). **Not** implemented: LOP for
      a day with *zero* attendance record at all ("absent" in the literal
      sense) - that needs a working-day/holiday calendar to tell an actual
      no-punch absence apart from a weekend or holiday, and the holiday
      calendar is F3.6/F10, later in this same phase. An employee with no
      attendance rows this month (senior management, or anyone who
      genuinely doesn't punch a clock) simply has no entry in the
      backend's `lopByEmpNo` map, so the UI defaults them to 0 and HR
      edits it manually - exactly the "senior management -> stays 0 and
      manual" behaviour asked for, as a natural consequence of the data
      rather than a role-based special case.
- [x] Table header text on one line; column content justified - applied
      the F0.1 visual language by hand (`text-label font-semibold
      whitespace-nowrap`, `bg-table-header`) rather than importing
      `ui/data-table.tsx`, since F0.1 (PR #21) is not merged yet and this
      branch is off `origin/main`. Follow up with the real `DataTable`
      migration once F0.1 lands, per F0.1's own deferred-migration list.
- [x] Net payable, paid days recompute live when LOP is edited - already
      true in the existing code (`calculatePayslip` re-runs per render
      from `payslipLopMap` state); confirmed unchanged by this PR.
- [x] "Generate" per row + "Generate All" both write `Payslip` rows and
      queue the payslip email - unchanged existing behaviour, still wired.

Checklist done when: open the screen in the current month, days are right
with no input, LOP shows real absence, generate-all produces correct
payslips, history lists them.

---

## F2. Reimbursements  - State: DONE

Req: a real employee reimbursement flow, senior-management approval, both
parties digitally sign, company-format PDF after approval.

- [x] Schema: `Reimbursement` (empno, submittedByRole, billTo:
      PROJECT|OFFICE|MISC, projectId?, description [required, may contain
      bullet lines], amount, status, approverEmpno [chosen senior-mgmt
      member], employeeSignedAt, approverSignedAt, pdfUrl, createdAt) +
      `ReimbursementFile` (reimbursementId, name, url, kind). Deliberately
      NOT routed through the shared `ApprovalRequest` engine (leave/comp-off)
      - the approver is one specific chosen person, not a role-resolved
      MANAGER/HR stage chain, so a direct status + approverEmpno is the
      whole story, matching this exact field list.
- [x] Migration (RUNBOOK section 5) - additive only, two new tables,
      applied to prod (`20260905082913_reimbursements`)
- [x] Employee form (My HR): bill-to selector, **description required**
      (textarea, bullet lines allowed), amount, **file upload** (receipts
      / any files, via the F0.8 private assets bucket), pick the
      senior-management approver (searchable combobox)
- [x] On submit: employee **digitally signs** (accept - `employeeSignedAt`
      set immediately), status `PENDING_APPROVAL`, notification to the
      chosen approver; row appears in the Reimbursements table for
      HR / Finance / Admin with status
- [x] Approver view (right drawer): see description + files (signed
      receipt links), Approve / Reject (reject requires a remark); on
      Approve the approver **digitally signs** (`approverSignedAt` set),
      status `APPROVED`
- [x] CEO is in the senior-management pool and can be the approver
      (pool = Users with role SENIOR_MANAGER/MANAGEMENT, or `is_ceo`)
- [x] After approval: generate the **Monthly Expense Sheet** PDF (F0.7
      engine, company logo + address + the organization blue, Travel/Conveyance +
      Accommodation/Refreshment tables - the one populated matches the
      request's own expense category - subtotals + grand total, signature
      row). Preview + download for employee and HR; blank sign box until
      that party has actually signed.
- [x] Old "Travel Claims"-labeled screen fully replaced; the Reimbursements
      screen no longer touches `financeApi`'s travel-claims data at all -
      it lists every reimbursement, filterable by status
- [x] Finance / Admin see the same list read-only (`/reimbursements/all`)

---

## F3. Leave and Comp-Off - employee (My HR)  - State: DONE

### F3.1 Layout
- [x] Leave Balance card = **same width** as the Apply-for-Leave card,
      and **vertically taller** (rows stack vertically instead of a grid)
- [x] Balances read **"used or left / total"** (decide: show `left / total`)
- [x] Show **comp-off credits** inside the same balance container

### F3.2 Merge comp-off into leave
- [x] Remove the separate **Comp-Off** tab; comp-off is a leave-type
      option in the single Apply form, and the work-permission request +
      credits list are inline sections on the same page
- [x] Remove the **Approvals** tab from the employee view. A manager who
      is stage-1 approver still needs a way to act (stage 1 is the
      reporting manager, not HR - see F3.5), so a lightweight
      "Approvals Awaiting You" section (not a tab) plus the existing
      notification-inbox quick-decide cover that instead of a persistent
      tab.

### F3.3 Apply form
- [x] Leave Type select + Half-day / Full-day + start/end date (shared
      date picker) + reason
- [x] **Gender-specific leave types** (confirmed with user 2026-09-05):
      CL / SL / EL / PROBATION / COMP_OFF are universal; PMS / MATERNITY /
      MISCARRIAGE are female-only; PATERNITY is male-only. Probation is a
      2-month window (`leave.probation.duration_months`); unused
      probation-accrued leave expires the day after the window ends
      (`probationLeaveExpiry.job.ts`).
- [x] Females get one extra balance card at the top: **1 / 1 per month**,
      resets monthly, never carried forward, labeled "Monthly Wellness Day"
      (does not name the reason)

### F3.4 Reminder
- [x] On a pending application: a **Remind approver** button -> sends a
      reminder to the current-stage approver (manager or all of HR) using
      a default message, or the employee writes a custom message.
      Rate-limited server-side to once / 12h per application.

### F3.5 Two-level approval (approver side)
- [x] Approval opens in the **right drawer** for the approver
- [x] Stage 1 = **reporting manager**, Stage 2 = **HR** (pre-existing
      engine, unchanged). HR only sees / can action it once the manager
      has approved.
- [ ] Reject requires a **remark chosen from a dropdown** (dropdown option
      list still unanswered) - shipped as a **required free-text remark**
      instead; the drawer is structured so a dropdown can be dropped in
      once the list is confirmed.
- [x] On final HR approval: employee gets a "leave approved" notification;
      balances decrement (pre-existing)

### F3.6 Holiday calendar (in the container)  - State: DONE
- [x] Small month calendar view inside the leave container, holidays
      marked. `HolidayCalendarWidget.tsx`, hand-rolled month grid (no new
      dependency - `ui/calendar.tsx` depends on `react-day-picker`, which
      isn't an installed package; that component is dead code today).
- [x] A row below: **"Next holiday"** with date + name
- [x] Source: a holiday list HR maintains in Policy Configuration (F10);
      one edit updates every employee's calendar - both read from the
      same `GET /api/holidays`.

(F3.6 ships together with F10 on its own branch/PR, not this one.)

### F3.7 Lateness non-compliance
- [x] If an employee is late on more than **5%** of the month's working
      days so far, notify them of non-compliance immediately on punch-in
      (rate-limited to one notification per calendar month)

---

## F4. Leave - HR view  - State: DONE

- [x] Applications table with **search + filter** at the top and the
      approval **status** column (new "Applications" tab, org-wide,
      status dropdown + free-text search, plus a **Stage** column so HR
      can see whether an application is still with the manager)
- [x] Per person: **total leaves left**, and the remaining count **per
      category**, and the total (Org Overview tab: CL/SL/EL columns plus
      a **Total Left** column)
- [x] HR approval is the second stage (F3.5); HR cannot approve before
      the manager (pre-existing two-stage `ApprovalRequest` engine,
      unchanged; the new Applications table's Stage column surfaces this
      rather than re-implementing it)
- [ ] Uses the shared table (F0.1) - F0.1 (`ui/data-table.tsx`) is not
      merged yet, so this ships hand-styled to match its conventions;
      migrate once F0.1 lands, same as F1/F5 and the rest of this phase.

---

## F5. Attendance - HR view  - State: DONE (`AttendanceHrms`, `AttendanceComplianceHrms`, `attendanceRoutes`, `AttendanceRecord`)

Req: strip the HR attendance screen to a compliance register.

- [x] Remove everything else from the HR "Attendance" screen (punch
      card, personal records) - HR view is org-only. Split into two
      screens: `/hrms/attendance` (`AttendanceHrms`, personal punch card
      + my records, everyone incl. HR staff for their own attendance) and
      `/hrms/attendance/compliance` (`AttendanceComplianceHrms`, org-only,
      the HR nav item now points here instead).
- [x] **Top card**: Best compliance - top 3, Worst compliance - top 3,
      each with the percentage
- [x] **Search** box, then a **table**: every employee, live attendance
      state, **compliance score %**
- [x] Click an employee -> right drawer: full attendance record +
      analytics - absent days, late count, red days, half-days, trend.
      Charts: a monthly calendar heat strip (hand-rolled grid) + a bar of
      present / late / absent + a compliance-trend line (recharts, same
      library already used elsewhere in the app).
- [x] Compliance score formula (confirmed with user 2026-09-05, simple
      default): `100 - 2*lateDays - 5*absentDays`, clamped to 0-100.
      Absences weigh more than lateness. A day covered by an APPROVED
      leave application is excused, not counted absent. Both weights are
      PolicyConfig keys (`attendance.compliance.late_penalty_points` /
      `absent_penalty_points`), editable from Policy Configuration like
      every other business-rule constant in this app.

---

## F6. Document Center - HR  - State: DONE (`DocumentsHrms`, `employeeDocumentRoutes`, `hrDocumentRoutes`, `HrDocument` + `EmployeeDocument`)

- [x] HR screen lists **every file HR has uploaded** as small cards;
      click -> preview (F0.3 drawer)
- [x] When HR **assigns** a document to the team / a person, it appears in
      that employee's **My Documents** automatically (one `HrDocument`
      upload fans out one `EmployeeDocument` copy per target employee, so
      an employee's own list stays a simple query by their own empno -
      see the code comment on `hrDocument.service.ts` for why it isn't
      one shared row instead)
- [x] Employee side: classify each doc **Company** vs **Personal**;
      search + filter
- [x] Backend: new `HrDocument` model carries `assignedTo` (empno[]) /
      `assignedToAll` (the "ALL" case) and `uploadedBy`; the existing
      `EmployeeDocument` gains `classification` (COMPANY|PERSONAL,
      employee-set) and `sourceHrDocumentId` linking a copy back to the
      HR upload it came from. Migration `20260905085925_document_center`,
      additive only, applied to prod.

---

## F7. Issue Management - HR  - State: DONE (`GrievanceHrms`, `grievanceRoutes`, `Grievance`)

- [x] All issues in a table: status, deadline, description, raised-by,
      assignee
- [x] Click -> right drawer, full detail in the standard format; HR marks
      **resolved / unresolved** (and can reopen a Resolved issue back to
      In Progress)
- [x] HR can **assign** an issue to other people -> they are notified; the
      assignee can mark it In Progress / complete (Resolved), but not
      Close it - closing is HR's final call once it "flows back to HR"
      (enforced server-side, not just hidden in the UI)
- [x] HR view is **organisation-level list + completion state only**
- [x] Schema: `Grievance` gets `assigneeEmpno`; `slaDeadline` (pre-existing)
      already covers "deadline"; `GrievanceStatus` gained `ASSIGNED`
      (Open / Assigned / In progress / Resolved / Closed). Migration
      `20260905091603_grievance_assignment`, additive only, applied to prod.

---

## F8. IT Asset Issuance  - State: DONE (`ITAssetsHrms`, `assetRoutes`, `assetHealth.service`, `AssetAssignment`, `ITAssetDetail`)

Req: move it into Onboarding, reuse the admin component, use it
post-joining, and give HR a full asset register.

- [x] Nav: **IT Asset Issuance** moved under the **Onboarding** section;
      a "My IT Assets" self-service entry added under My HR
- [x] Reuse the same backend endpoint/data model as the admin panel's
      asset-assign form (`POST /api/assets/assignments`,
      `AssetAssignment.itAssets`). The literal admin JSX component is a
      route-coupled full-screen modal that redirects to
      `/admin-dashboard` on save, so it isn't embeddable as-is; the HRMS
      issue form is an equivalent HRMS-styled flow against the same
      endpoint. `ITAssetFormHrms` (the old bespoke JSON-blob form) is
      retired.
- [x] Type an employee code -> prefill name, department, designation,
      DOJ, reporting manager, contact (via `GET /employee/:id`)
- [x] Only available **after the joining date is confirmed** - the issue
      form blocks with a message until the looked-up employee's
      `dateOfJoining` is set and not in the future. (Interpreted as a
      gate on the form rather than a literal embedded step inside the
      onboarding pipeline UI, to keep scope contained.)
- [x] HR **asset register** (`GET /assets/register`): every issued IT
      asset - to whom, when, health status - searchable, click a row for
      the drawer.
- [x] **Status = an asset-health query the employee raises** (`PATCH
      /assets/detail/:id/health`, ownership-checked): dropdown (Working
      fine / Needs service / Needs replacement / Damaged / Lost); a
      reason is required for anything other than Working Fine, plus an
      optional description; Admin-dept users are notified on a
      non-Working-Fine report.
- [x] Click a record -> right drawer: make / model / serial / asset tag,
      photo + serial-plate photo, plus the employee fields.
- [x] Storage: F0.8 private assets bucket for the photos (`POST
      /assets/detail/:id/photo`, read via a signed URL), stored on the
      `ITAssetDetail` row.
- [x] Schema: `ITAssetDetail` gains `healthStatus` (enum
      `AssetHealthStatus`), `healthReason`, `healthNote`, `photoUrl`,
      `serialPlateUrl` (all on the per-asset row, not the per-employee
      `AssetAssignment` aggregate). Migration
      `20260905093113_asset_health`, additive only, applied to prod.

---

## F9. Onboarding form generation (ESI / EPF / Nomination)  - State: DONE (faithful PDF capture + stored copy)

Req: candidate fills the data in the product UI; the exact company-format
form with the data in the right slots renders for HR + candidate download.
Repeated data is entered once.

- [x] Study the statutory ESI/EPF/Form-2 layouts - the three form
      components (`ESIForm1`, `EPFDeclarationForm`,
      `NominationandDeclarationForm`) already render faithful full-fidelity
      HTML layouts of each statutory form and load the candidate's
      submitted data into the right slots
- [x] Input UI already exists (grouped, validated, candidate-facing) and
      is the single source of truth for the field set - not rebuilt
- [x] PDF is captured from the already-rendered form via the F0.7
      capture-and-slice engine (`exportPagesToPdf`), NOT `renderCompanyDoc`
      (its the organization letterhead must not appear on a government form). New
      `Frontend/src/app/lib/formPdf.ts` wraps capture + download + store.
      Replaces the old `window.print()` and the hand-maintained
      `buildESIFormHtml`/... string builders as the fidelity path.
- [x] Preview + download for the candidate and for HR: "Download PDF"
      button in `FormSubmitHeader` (both candidate and HR review mode);
      on submit the rendered form is captured, uploaded and linked to the
      submission (`pdfUrl` column, prod migration
      `20260907144335_onboarding_form_pdf`, RUNBOOK section 5). HR sees a
      direct PDF link per form in `OnboardingHrms`, and "Mark Checked"
      reuses the stored copy when present.

Scoping notes:
- The "shared Personal details block" was not built - the existing forms
  already collect their fields and the candidate portal drives all three;
  a shared block is a UX refactor of working screens with no functional
  gap, deferred rather than risk a rewrite of statutory layouts.
- The old HTML-string builders (`hrDocumentBuilders.ts`) are kept as a
  fallback because `AdminDashboard` still calls them directly.

---

## F10. Policy Configuration  - State: PARTIAL (holiday calendar editor shipped; birthday/anniversary events feed deferred - see below)

- [x] **Holiday calendar editor**: pick dates, mark **festival name** and
      **Govt / Non-govt**; a searchable master list of Indian festivals
      (govt + optional) to select from. New card at the top of Policy
      Configuration - `Combobox` (searchable, `allowCreate` for a custom
      name) over `config/indianHolidaySuggestions.ts`, a name+suggested-type
      list only. Deliberately carries **no dates** for lunar-calendar
      festivals (Diwali, Holi, Eid, Raksha Bandhan, ...) - their Gregorian
      date shifts every year and guessing it risked putting a wrong
      statutory holiday on the calendar; HR always picks the actual date.
      The handful with a genuinely fixed date (Republic Day, Independence
      Day, Gandhi Jayanti, Christmas, New Year's Day, Maharashtra Day) get
      one pre-filled, still editable.
- [x] Working-days rule (F1) surfaced here as **read-only** (a one-line
      note: "computed automatically ... not a setting") - it's a pure
      calendar-day formula, not a policy number, so there's nothing to
      make "configurable" without adding a fake control that does nothing.
- [ ] The calendar also shows **birthdays, work anniversaries, marriage
      anniversaries, years-completed milestones** - everyone gets a
      notification on the day. **Deferred** - this needs a new daily
      notification job (following the existing `jobs/*.job.ts` +
      `registerDailyJob` pattern - `scheduler.ts` is a registry, nothing
      birthday-related is registered on it yet, despite RUNBOOK's
      scheduled-jobs table describing one) and its own policy decision
      (which anniversaries trigger a notification - every year? every 5?
      - is not specified anywhere and would be guessing). Real scope
      distinct from the holiday calendar itself; better as its own
      follow-up than shipped half-built here.
- [x] Schema: `Holiday` (date, name, type GOVT|OPTIONAL|COMPANY,
      createdBy) - prod migration `20260905023813_holiday_calendar`
      applied by hand (RUNBOOK section 5). Events (birthdays/anniversaries)
      are still derived from `Employee` dates, not stored - moot until the
      deferred piece above is built.
- [x] One HR edit propagates to every employee's leave-container calendar
      (F3.6) and the events feed - both F10's editor and F3.6's widget
      read the same `GET /api/holidays`, so a write from one is
      immediately visible to the other with no caching or duplication.

---

## F11. Company Policies  - State: DONE

Req: a nav item **above Policy Configuration**; HR-only manage.

- [x] HR nav item "Company Policies" added directly above "Policy
      Configuration" in the Employment group (`navigationConfig.ts`); the
      Manage / Audit tabs are already HR-only in `CompanyPoliciesHrms`.
- [x] HR publishes / versions policies (title, file, **effective date**,
      **active**). Each upload is still its own immutable row
      (version = prev + 1, previous version auto-retired). New:
      `effectiveDate` column + input; retire / reactivate a policy in
      place without a new version (`PATCH /policy-documents/:id/active`,
      `setPolicyDocumentActive`, audited). A "Manage" table lists every
      policy incl. retired. (Rich-text "body" policies not added - file
      upload is the shipped mechanism and covers the requirement.)
- [x] Read, agreed and **digitally signed** by every employee. Signing
      now opens a dialog that requires the employee to type their full
      name; a blank name is rejected server-side. Publishing a policy
      fan-outs a `policy_published` notification (requiresAction) to
      every active employee so an unsigned policy is a standing to-do.
- [x] Every acknowledgment stored with **typed signature name**
      (`PolicyAcknowledgment.signatureName`, prod migration
      `20260907150302_policy_effective_date_signature`) alongside the
      existing content hash / timestamp / IP / user agent. Surfaced as a
      "Signed As" column in the audit log. A retired policy can no longer
      be acknowledged.
- [x] New joiners auto-assigned: `getMyAcknowledgmentStatus` always
      computes the pending list from every active policy, so a new
      employee sees all active policies as unsigned to-dos with no
      per-joiner assignment step. The publish-time notification covers
      everyone active at publish time.

---

## F12. Exit process  - State: DONE (overview timeline + F&F autofill + handoff notifications on top of the scaffold)

Req: mirror onboarding - streamline and speed the exit, automate fields,
employee-filled forms in the product UI, company-format PDFs.

- [x] Exit flow: the five slices (checklist / handover / no-dues /
      settlement / exit interview) each have a product-UI form and open
      the shared `ExitCase` on first save. New **Exit Overview** page
      (`/hrms/exit`, nav item at the top of Separation) - one row per
      case with a per-slice filled/empty timeline, status badge, LWD, and
      a jump into each slice. Exit interview uses the existing public
      token page the departing employee fills.
- [x] Autofill: the header prefills name / designation / department / DOJ
      from the employee record. **F&F figures** now autofill from records
      via `GET /exit/case/:empNo/settlement-suggestion`
      (`exitSettlement.service`): salary payable (annual gross / 365 x
      days to LWD), leave encashment (unused EL x annual basic / 365),
      gratuity (>= 5 completed years, last basic monthly x 15 / 26 x
      years). An "Auto-fill from records" button on the settlement form
      fills the line items and shows the basis; everything stays editable.
- [x] HR downloads the filled company-format PDF per slice
      (`DownloadPdfButton` + the `buildXDoc` builders). The departing
      employee fills + downloads their exit interview via the public
      token page.
- [x] Status timeline visible to HR (the Overview page). Notifications at
      the two handoffs that need someone else to act: **case opened**
      (HR + reporting manager, `exit_clearance`, requiresAction) and
      **F&F settlement recorded** (HR + reporting manager).

Scoping notes:
- The 5 exit docs keep their `buildXDoc` HTML-string builders rather than
  moving to `renderCompanyDoc` - same call as F9 (the builders already
  produce the company format; a template rewrite is risk with no
  functional gain), and `DownloadPdfButton` already renders them to PDF.
- No new schema: `ExitCase` already carries every slice as JSON plus
  status + interview token. F12 is purely additive service/UI code, so
  no prod migration.
- No formal status state-machine beyond the existing
  Open/InProgress/Cleared/Settled/Closed field - transitions stay a
  manual HR call; the Overview timeline makes progress visible without
  forcing a rigid workflow.
- Relieving letter stays in its existing `RelievingOutput` flow, not
  duplicated into F12.

---

## Implementation order

Work top to bottom. Each numbered item is its own branch + PR. Do not
batch across groups.

**Phase 0 - foundations (unblocks everything):**
1. F0.2 theme (white surfaces + white shadow)
2. F0.1 shared table + row-actions + inline edit + audit hook
3. F0.3 drawer (full height + resizable everywhere)
4. F0.7 company-doc generator engine (no templates yet)
5. F0.5 audit-log schema + capture + `/audit` screen
6. F0.4 notification popover + `/inbox`
7. F0.6 idle timeout
8. F0.8 asset storage bucket

**Phase 1 - payroll + leave (highest daily use):**
9. F1 Salary and Payroll
10. F3 Leave/Comp-off employee + F3.6 holiday container + F10 holiday editor
11. F4 Leave HR view
12. F3.7 lateness non-compliance

**Phase 2 - reimbursements + attendance:**
13. F2 Reimbursements (+ its F0.7 template)
14. F5 Attendance HR compliance register

**Phase 3 - documents, issues, assets:**
15. F6 Document Center
16. F7 Issue Management
17. F8 IT Asset Issuance (move + register + health status)

**Phase 4 - forms + policies + exit:**
18. F9 Onboarding form generation (ESI/EPF/Form-2 templates)
19. F11 Company Policies
20. F12 Exit process (+ its 5 templates)

## Open questions for the user

- The definitive **gender-specific leave-type list** (which types are
  general, male-only, female-only, and their annual quotas) - still open
- The **rejection-remark dropdown** options for leave (and reimbursement)
  - still open
- ~~Confirm balances display~~ - **resolved 2026-09-05: `left / total`**
- ~~Compliance-score formula~~ - **resolved 2026-09-05: simple default**
  (100 minus a per-late-day penalty minus a per-absent-day penalty, with a
  small grace period - 10-15 min - before a punch-in counts as late;
  Claude picks reasonable weights and documents them when F5 is built)
- ~~Attendance analytics chart set~~ - **resolved 2026-09-05: use the
  proposed set** (calendar heat strip + present/late/absent bar +
  compliance-trend line)
- ~~Whether Finance keeps Travel Claims~~ - **resolved 2026-09-05: Travel
  Expense and Reimbursements are different things - keep them fully
  separate.** Finance's existing Travel Claims screen is untouched; F2
  Reimbursements is its own independent flow, not a replacement or a
  merge. (F2's Monthly Expense Sheet template can still have its own
  Travel/Conveyance line-item table per the source image - that is a
  layout detail of F2's document, not a claim on Finance's Travel Claims
  system.)
