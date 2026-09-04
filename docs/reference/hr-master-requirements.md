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

### F0.1 One table / list design system  - State: NONE
The req: every table across the product looks and behaves the same;
white card body, header row and group-divider rows the only tinted parts;
borders unchanged; header text on **one line**, column content justified so
each header reads in one line (payroll screenshot); every cell editable in
place where it makes sense; one action-icon vocabulary (trash red, tick
green, eye = preview, download, three-dot = more, paper-plane = send),
always borderless.

- [ ] `ui/data-table.tsx` - columns (key, header, width, align, render,
      editable), rows, `onCellCommit`, `groupBy`, `getRowActions`
- [ ] `ui/row-actions.tsx` - the icon set, one component
- [ ] Header: `white-space: nowrap`, auto/again-fit width, `text-label`
      weight per the reference; content justified to the header
- [ ] Inline edit: bare field, empty shows a muted `-`; commit -> PATCH ->
      optimistic -> audit-log row (F0.5) -> propagates everywhere the field
      shows
- [ ] Migrate, one PR each: Payroll, Reimbursements, Leave (HR),
      Attendance (HR), Documents, Issues, IT Assets, Onboarding records,
      Exit, plus the already-shipped task list / board

### F0.2 Theme: white surfaces + white shadow  - State: NONE
- [ ] `--card` and the navbar surface -> pure white (`#ffffff`); sidebar
      already near-white, align them
- [ ] Replace the grey `--shadow-*` with a light "extended white" lift
      (soft, wide, low-opacity light shadow + hairline ring) so white cards
      still separate from the white canvas
- [ ] Keep `--border` as-is
- [ ] Table header + group-divider rows keep a faint tint (`--table-header`)
- [ ] QA both themes, all dashboards (this is the risky one - do a full
      route walk)

### F0.3 Right drawers - shared, full height, resizable  - State: PARTIAL
`ui/dialog.tsx` drawer mode + `resizable` exists. The req: every right
drawer is full viewport height and drag-resizable from its left border;
all previews / reviews (onboarding forms, offer letter, agreements, exit
forms, issue detail, leave approval, asset detail) use it.
- [ ] Drawer variant defaults to `inset-y-0` full height
- [ ] Every drawer passes `resizable`
- [ ] Retire `ResizableDrawer` and the bespoke preview modals onto it

### F0.4 Notification panel -> popover; new Inbox page  - State: NONE
- [ ] Notification panel: `Popover` not drawer, ~50% shorter, ~25%
      narrower, rounded, anchored just below the navbar with a small gap;
      per-category colour; global search dropdown uses the same top offset
- [ ] **Inbox page** at `/inbox`, nav item directly under "Dashboard".
      Outlook split: left = every notification / message / approval /
      reminder, categorised (All, Approvals, Tasks, Mentions, Reminders,
      Issues, System); right = the selected item's detail / preview with
      its inline actions (approve, reply, open). Marks read on view.
- [ ] Backend: the notification list already exists; add a "thread/detail"
      shape per type so the right pane can render + act

### F0.5 Comprehensive audit log  - State: PARTIAL (schema/RLS/screen shipped; capture is wired for the one flow F0.1 proved, not swept product-wide yet)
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
- [ ] Capture: `employeeController.updateEmployee` now passes
      `targetEmpno`/`entityType`/`entityId`/`fieldName` (proving the F0.1
      inline-edit path end to end - Designation edits on Employee Master
      show up in `/audit` with the right employee and field). Sweeping
      every other service-layer mutation to populate these same fields is
      a large, open-ended change across the whole backend; left for each
      area's own feature work (F1-F12) to do as it touches that
      controller, same pattern as F0.1's table migration and F0.3's
      drawer migration.

### F0.6 Idle timeout  - State: NONE
After N hours of no interaction, warn (toast + Web Notification) with
"Stay signed in"; on first login ask preferred active window (1h or 3h
only). `useIdleTimeout` hook + `AppShell` provider.

### F0.7 Company-format document generator  - State: PARTIAL (offer letter only)
One engine that takes structured data + a template id and renders the
exact company-format document (logo, address block, COMPANY blue, aligned
tables) for **preview + download**, HR side and employee/candidate side.
Templates needed: reimbursement expense sheet, ESI form 1, EPF form 11,
nomination form 2, exit checklist, exit interview, handover, no-dues,
full-and-final. Study each source doc in `docs/reference/hr-forms/`,
derive the exact fields, generate the input UI, map UI -> template slot.
- [ ] `Frontend/src/app/lib/docTemplates/` - one module per template
      (field list + layout), plus a shared `renderCompanyDoc(templateId,
      data)` -> HTML -> PDF
- [ ] Signature areas: filled when signed digitally, blank when the copy
      is meant for a wet signature
- [ ] Store the generated PDF (Supabase storage) and link it to the record

### F0.8 Supabase storage - asset bucket  - State: NONE
- [ ] New bucket / folder `assets/` for asset photos + serial-plate
      images; link each file to the `AssetAssignment` / `ITAssetDetail`
      row; signed-URL read

---

## F1. Salary and Payroll  - State: PARTIAL (`PayslipGenerationHrms`, `payslipRoutes`, `SalaryStructure`, `Payslip`)

Req: strip the screen to essentials, automate working days, autofill LOP
from attendance.

- [ ] Remove the **Automated (From CTC) / Manual (Custom)** toggle - keep
      only the automated path
- [ ] Remove the **Month / Year / Working Days** inputs from the UI
- [ ] Backend computes the working-days figure for the **current month**
      for every employee: Feb = 29 in a leap year else 28; other months
      30 or 31 as per the month. Expose as a config the payroll run reads.
- [ ] Screen keeps: heading + subtitle, the employee table, **Generate
      All Payslips** button (restyle - primary, better icon), **View
      History** button
- [ ] **LOP Days** column: editable, but **prefilled from that employee's
      attendance** for the month (absent / red days). Senior management
      has no attendance -> their LOP stays 0 and manual.
- [ ] Table header text on one line; column content justified (F0.1)
- [ ] Net payable, paid days recompute live when LOP is edited
- [ ] "Generate" per row + "Generate All" both write `Payslip` rows and
      queue the payslip email

Checklist done when: open the screen in the current month, days are right
with no input, LOP shows real absence, generate-all produces correct
payslips, history lists them.

---

## F2. Reimbursements  - State: NONE (only an `ApprovalEntityType.REIMBURSEMENT` enum value; the current "Travel Claims" screen is a separate Finance thing)

Req: a real employee reimbursement flow, senior-management approval, both
parties digitally sign, company-format PDF after approval.

- [ ] Schema: `Reimbursement` (empno, submittedByRole, billTo:
      PROJECT|OFFICE|MISC, projectId?, description [required, may contain
      bullet lines], amount, status, approverEmpno [chosen senior-mgmt
      member], employeeSignedAt, approverSignedAt, pdfUrl, createdAt) +
      `ReimbursementFile` (reimbursementId, name, url, kind)
- [ ] Migration (RUNBOOK section 5)
- [ ] Employee form (My HR): bill-to selector, **description required**
      (textarea, bullet lines allowed), amount, **file upload** (receipts
      / any files), pick the senior-management approver
- [ ] On submit: employee **digitally signs** (accept), status
      `PENDING_APPROVAL`, notification + task to the chosen approver; row
      appears in the Reimbursements table for HR / Finance / Admin with
      status
- [ ] Approver view (right drawer): see description + files, Approve /
      Reject (reject needs a remark); on Approve the approver **digitally
      signs**, status `APPROVED`
- [ ] CEO is in the senior-management pool and can be the approver
- [ ] After approval: generate the **Monthly Expense Sheet** PDF (F0.7,
      company logo + address + COMPANY blue, Travel/Conveyance +
      Accommodation/Refreshment tables, subtotals + grand total, signature
      row). Preview + download for employee and HR. If printed for a wet
      signature, the sign boxes are blank.
- [ ] Remove the "Travel Claims" wording from the Reimbursements screen;
      it lists every reimbursement, filterable by status
- [ ] Finance / Admin see the same list read-only where their flows need it

---

## F3. Leave and Comp-Off - employee (My HR)  - State: PARTIAL (`LeaveHrms`, `leaveRoutes`, 2-stage approval config, comp-off model)

### F3.1 Layout
- [ ] Leave Balance card = **same width** as the Apply-for-Leave card,
      and **vertically taller**
- [ ] Balances read **"used or left / total"** (decide: show `left / total`)
- [ ] Show **comp-off credits** inside the same balance container

### F3.2 Merge comp-off into leave
- [ ] Remove the separate **Comp-Off** tab; comp-off becomes a leave-type
      option in the single Apply form (it is already an application that
      links `compOffCreditId`)
- [ ] Remove the **Approvals** tab from the employee view (approvals are
      HR-only, on the HR screen)

### F3.3 Apply form
- [ ] Leave Type select + Half-day / Full-day + start/end date (shared
      date picker) + reason
- [ ] **Gender-specific leave types**: males see General + male-specific;
      females see General + female-specific (need the definitive list of
      types per gender - user to confirm or point to the list)
- [ ] Females get one extra balance card at the top: **1 / 1 per month**,
      resets monthly, never carried forward (do not label the reason)

### F3.4 Reminder
- [ ] On a pending application: a **Reminder** button -> sends a reminder
      to the current approver using a preconfigured template, or the
      employee writes a custom message. Rate-limit (e.g. once / 12h).

### F3.5 Two-level approval (approver side)
- [ ] Approval opens in the **right drawer** for the approver
- [ ] Stage 1 = **reporting manager**, Stage 2 = **HR**. HR only sees /
      can action it once the manager has approved.
- [ ] Reject requires a **remark chosen from a dropdown** (define the
      list) + optional free text; the same remark control is available on
      approve
- [ ] On final HR approval: employee gets a "leave approved" notification;
      balances decrement

### F3.6 Holiday calendar (in the container)
- [ ] Small month calendar view inside the leave container, holidays
      marked
- [ ] A row below: **"Next holiday"** with date + name
- [ ] Source: a holiday list HR maintains in Policy Configuration (F10);
      one edit updates every employee's calendar

### F3.7 Lateness non-compliance
- [ ] If an employee is late on more than **5%** of the month's working
      days, notify them of non-compliance immediately (a scheduled check
      or on punch-in)

---

## F4. Leave - HR view  - State: PARTIAL

- [ ] Applications table with **search + filter** at the top and the
      approval **status** column
- [ ] Per person: **total leaves left**, and the remaining count **per
      category**, and the total
- [ ] HR approval is the second stage (F3.5); HR cannot approve before the
      manager
- [ ] Uses the shared table (F0.1)

---

## F5. Attendance - HR view  - State: PARTIAL (`AttendanceHrms`, `attendanceRoutes`, `AttendanceRecord`)

Req: strip the HR attendance screen to a compliance register.

- [ ] Remove everything else from the HR "Attendance" screen (punch
      card, personal records) - HR view is org-only
- [ ] **Top card**: Best compliance - top 3, Worst compliance - top 3,
      each with the percentage
- [ ] **Search** box, then a **table**: every employee, live attendance
      state, **compliance score %**
- [ ] Click an employee -> right drawer: full attendance record +
      analytics - absent days, late count, red days, half-days, trend.
      Charts: a monthly calendar heat strip + a bar of present / late /
      absent + a compliance-trend line. (confirm chart choices)
- [ ] Compliance score formula: define (e.g. `100 - late_penalty -
      absence_penalty`), documented

---

## F6. Document Center - HR  - State: SCAFFOLD (`DocumentsHrms`, `policyDocumentRoutes`, `Document`)

- [ ] HR screen lists **every file HR has uploaded** as small cards;
      click -> preview (F0.3 drawer)
- [ ] When HR **assigns** a document to the team / a person, it appears in
      that employee's **My Documents** automatically
- [ ] Employee side: classify each doc **Company** vs **Personal**;
      search + filter
- [ ] Backend: `Document` gets `assignedTo` (empno[] or "ALL"),
      `classification` (COMPANY|PERSONAL, employee-set), `uploadedBy`

---

## F7. Issue Management - HR  - State: PARTIAL (`GrievanceHrms`, `grievanceRoutes`, `Grievance`)

- [ ] All issues in a table (shared): status, deadline, description,
      raised-by, assignee
- [ ] Click -> right drawer, full detail in the standard format; HR marks
      **resolved / unresolved**
- [ ] HR can **assign** an issue to other people -> they are notified; the
      assignee can mark it complete -> status flows back to HR
- [ ] HR view is **organisation-level list + completion state only**
- [ ] Schema: `Grievance` gets `assigneeEmpno`, `deadline`, a status that
      supports Open / Assigned / In progress / Resolved / Closed

---

## F8. IT Asset Issuance  - State: PARTIAL (`ITAssetFormHrms`, `assetRoutes`, `AssetAssignment`, `ITAssetDetail`; admin has an asset form)

Req: move it into Onboarding, reuse the admin component, use it
post-joining, and give HR a full asset register.

- [ ] Nav: **IT Asset Issuance** moves under the **Onboarding** section
- [ ] Reuse the **admin panel's** asset-assign component (same form + drawer)
- [ ] Type an employee **name or code** -> prefill name, department,
      designation, DOJ, reporting manager, office, contact
- [ ] Only available **after the joining date is confirmed**; it is a step
      in the candidate onboarding flow (opens when onboarding completes)
- [ ] HR **asset register**: every issued asset - to whom, when, status
- [ ] **Status = an asset-health query the employee raises**: dropdown
      (Working fine / Needs service / Needs replacement / Damaged / Lost);
      the employee must add a **reason + description**, stored on the record
- [ ] Click a record -> full detail: laptop make, model no., serial no.,
      **photo of the unit**, plus all employee + asset fields
- [ ] Storage: F0.8 bucket for the photos, linked to the asset
- [ ] Schema: `ITAssetDetail` / `AssetAssignment` gain `healthStatus`,
      `healthReason`, `healthNote`, `photoUrl`, `serialPlateUrl`

---

## F9. Onboarding form generation (ESI / EPF / Nomination)  - State: PARTIAL (public form pages exist; PDF fidelity poor)

Req: candidate fills the data in the product UI; the exact company-format
form with the data in the right slots renders for HR + candidate download.
Repeated data is entered once.

- [ ] Study `docs/reference/hr-forms/` (and the statutory ESI/EPF/Form-2
      layouts) - derive the exact field set for each
- [ ] Build the input UI from those fields (grouped, validated), one
      shared "Personal details" block reused across forms
- [ ] `renderCompanyDoc` template per form (F0.7); no overflow, correct
      alignment
- [ ] Preview + download for the candidate and for HR; store the PDF

---

## F10. Policy Configuration  - State: PARTIAL (`PolicyConfigHrms`, `policyConfigRoutes`, `PolicyConfig` key-value)

- [ ] **Holiday calendar editor**: pick dates, mark **festival name** and
      **Govt / Non-govt**; a searchable master list of Indian festivals
      (govt + optional) to select from
- [ ] Working-days rule (F1) surfaced here as read-only or configurable
- [ ] The calendar also shows **birthdays, work anniversaries, marriage
      anniversaries, years-completed milestones** - everyone gets a
      notification on the day
- [ ] Schema: `Holiday` (date, name, type GOVT|OPTIONAL|COMPANY,
      createdBy); events are derived from `Employee` dates, not stored
- [ ] One HR edit propagates to every employee's leave-container calendar
      (F3.6) and the events feed

---

## F11. Company Policies  - State: SCAFFOLD (`CompanyPoliciesHrms`, `policyDocumentRoutes`, `PolicyDocument`, `PolicyAcknowledgment`)

Req: a nav item **above Policy Configuration**; HR-only manage.

- [ ] HR adds / edits / versions company policies (title, body / file,
      effective date, active)
- [ ] Each policy must be **read, agreed and digitally signed** by every
      employee; unsigned = a standing to-do for the employee
- [ ] Every acknowledgment stored (`PolicyAcknowledgment` - already has
      content hash, timestamp, IP; add typed signature name)
- [ ] New joiners auto-assigned all active policies (ties into F0.7 /
      onboarding)

---

## F12. Exit process  - State: SCAFFOLD (`ExitProcessPage`, `exitRoutes`, `ExitCase` with JSON checklist/handover/noDues/settlement/interview + `interviewToken`)

Req: mirror onboarding - streamline and speed the exit, automate fields,
employee-filled forms in the product UI, company-format PDFs.

- [ ] Design the exit flow: Initiate (HR, from an employee) -> Checklist
      (owners tick activities) -> Handover (departing employee fills, in
      the product UI) -> No-dues (departments clear) -> Exit interview
      (public token page, already scaffolded) -> Full-and-final (HR, most
      figures auto from salary + attendance + leave balance) -> Relieving
      letter -> Closed
- [ ] Each of the 5 documents (`docs/reference/hr-forms/`) gets a
      `renderCompanyDoc` template + a product-UI form; autofill everything
      derivable (name, EMPNO, designation, department, DOJ, LWD, F&F
      numbers)
- [ ] HR + employee both get the filled PDFs to download
- [ ] Status timeline visible to HR; notifications at each handoff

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
  general, male-only, female-only, and their annual quotas)
- The **rejection-remark dropdown** options for leave (and reimbursement)
- Confirm balances display as **`left / total`** (not `used / total`)
- Compliance-score **formula** (attendance) and the **late** definition
  (grace minutes)
- Attendance analytics **chart set** (proposed: calendar heat strip +
  present/late/absent bar + compliance-trend line)
- Whether Finance keeps its existing **Travel Claims** screen or that is
  fully replaced by F2
