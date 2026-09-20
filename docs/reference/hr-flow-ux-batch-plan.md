# HR flow + product-wide UX batch - plan

Status: 2 bugs fixed on `fix/hr-flow-and-session` (session logout race,
offer-accept notification). Everything else below is scoped, not built -
this batch is several weeks of work across the whole product.

Rules unchanged: plain ASCII; no AI-sounding copy; no Co-Authored-By
trailer; `rag_backend/.env` is PROD, only the RUNBOOK section 5
hand-migration path touches it.

---

## A. Direct questions answered

### A1. "Is the onboarded employee an account here, with new fields / rows / columns created per individual?"

**No per-person columns or tables are ever created.** The schema is fixed.
Each onboarded person becomes:

| Step | Where the data lands |
|---|---|
| Candidate fills the public onboarding form | `OnboardingSubmission.formData` - one **JSON blob**, not columns |
| HR "Register in master" (`employeeController`, ~line 203) | **one row** in `Employee`: ~40 typed columns + 7 JSON columns (`family`, `education`, `training`, `employment`, `languages`, `references`, `documents`) for repeating sections |
| HR sets a system role | **one row** in `User` (`employee_id`, `email`, `password_hash`, `role`, `department_id`) - this is the login |
| Downstream (assets, leave, agreement, policy sign-off) | rows in existing tables, keyed by `EMPNO` |

Adding a genuinely new *field* = a migration (one new column for everyone),
never a per-person column. Free-form / per-person data goes in the JSON
columns. This is the right design - per-person DDL is unqueryable and
unmanageable. If you want user-defined custom fields later, that is an
explicit "custom attributes" feature (a `employee_custom_fields` table +
a `employee_custom_values` table), still not per-person DDL.

### A2. "Candidate accepted the offer but HR saw no status change and got no notification."

Root cause, now fixed (`fix/hr-flow-and-session`):
- `HiringPipeline.acceptOffer` sent **zero notifications**. Added a
  fan-out to every HR user (`type: offer_accepted`, `requiresAction`).
- The recruitment-candidate stage update was wrapped in `.catch(() => {})`
  (silent). Now logs on failure.
- Still open: the standalone **"Create Offer Letter"** flow
  (`OfferLettersHrms` -> `offerLetterRoutes`) creates an `OfferLetter`
  with **no `recruitment_candidate_id`**, so even a correct accept can't
  move a pipeline stage - there is no pipeline row to move. If HR should be
  able to track those, the standalone form needs a "link to a recruitment
  candidate / role" picker, or those offers need their own status column
  surfaced in the Offer Letters table (`sent_status` / `accepted_at` ->
  a real status pill: Draft / Sent / Accepted / Onboarding).

### A3. "The web app logs out even with lots of activity."

Root cause, now fixed: **refresh-token rotation race.** Access token is
15 min; `/refresh` deletes the old refresh token and issues a new one.
When the access token expires mid-session, a burst of requests all 401 at
once, each POSTs `/refresh`, the first rotates the token, the rest send the
dead token, get 401, and `apiClient` logs the user out.

- `apiClient` now single-flights `/refresh` (one call, others await it).
- The server keeps a retired refresh token valid for a 20s grace window
  instead of deleting it, covering cross-tab bursts.

### A4. "Get the old structured offer-letter generation code back."

It is **not lost.** `Frontend/src/app/components/OfferLetterOutput.tsx`
(920 lines) is the rich generator: `buildPdfBase64()` with the organization's logo,
signature image, full-time **and** consultant modes, and the salary /
fee-structure annexure table. `OfferLetterForm.tsx` is its input form. The
"Create Offer Letter" button on the Offer Letters page uses this and it
works.

The problem is that the **recruitment "Send offer letter"** flow
(Interview Tracker) does **not** use it - `HiringPipeline.sendOffer` emails
a plain `emailShell()` HTML and the candidate accept page renders a
minimal view. See D3 for the fix (route the recruitment flow through the
same generator).

---

## B. Foundation - do this first, everything else depends on it

### B1. One table design system  (blocks C, D, E, F)

Today every screen hand-rolls its table markup, so headers, row height,
padding, and the action-icon vocabulary all differ. Build:

- `Frontend/src/app/components/ui/data-table.tsx` - one component for
  **both** the list view and the plain table view. Props: `columns`
  (key, header, width, align, render, editable), `rows`, `onCellCommit`,
  `groupBy`, `getRowActions`. Uses `ui/table.tsx` primitives underneath.
- **Column headers**: the size + weight from the reference image - bigger
  than today, lighter weight (`text-label` currently is semibold; the ask
  is larger + lighter). Add a `--table-head` type role or adjust
  `TableHead` in `ui/table.tsx`. Records: bigger, lighter too.
- **Action icons - one vocabulary, always borderless / no background**:
  - trash / delete -> `Trash2`, `text-crit`
  - approve / confirm -> `Check`, `text-good`
  - reject -> `X`, `text-crit`
  - view / preview -> `Eye`, `text-muted-foreground` hover `text-primary`
  - download -> `Download`, same
  - more -> `MoreVertical` (three-dot), opens a menu
  - send -> `Send` (paper plane)
  Ship as `ui/row-actions.tsx` (`<RowActions actions={[...]} />`).
- **Inline edit, every cell**: click a cell -> it becomes a bare input /
  select / date / assignee-popover (no filled box, no border - an empty
  cell shows a muted `-` so it reads as "fillable"). On blur/Enter ->
  `PATCH` the entity -> optimistic update -> **write an audit-log row**
  (see E) -> the change propagates anywhere that field is shown (already
  true where components refetch; make sure the drawer / list share state).
- Apply it to: My Tasks list + board + calendar, Interview Tracker,
  Offer Letters, Onboarding, the Drawing Register (F1), Finance tables,
  PMG tables. One PR per screen after the component lands.

### B2. Typography pass

- Body text: **+2px** and **heavier weight**, but "smooth not sharp" -
  bump `--fs-*` steps ~2px and lift `--fw-regular` to 450-500 where it
  reads thin; keep `text-rendering: optimizeLegibility` /
  `-webkit-font-smoothing: antialiased` (already on `body`? verify).
- Tags / pills / chips: padding proportional to text size - replace the
  fixed `px-2 py-0.5` on `ui/badge.tsx` with `px-2.5 py-1` and let it grow;
  audit every hand-rolled pill to use `<Badge>`.
- Sidebar items: the size + weight from the reference image (larger,
  specific weight) - adjust `LeftSidebar.tsx` `NavButton` +
  `sidebarMenuButtonVariants`.

### B3. Right-side drawers - shared behaviour

- **All** right drawers take the **full viewport height** and are
  **drag-resizable from the left border**. `ui/dialog.tsx` drawer mode +
  `resizable` already does the resize; make `inset-y-0` / full height the
  default for the drawer variant and confirm every drawer passes
  `resizable`. The old bespoke ones (`ResizableDrawer`,
  form-preview modals) migrate to this.
- Preview / review of any document (onboarding forms, offer letter,
  agreements) -> a right drawer that renders the PDF, not a centered
  modal, not the raw browser viewer.

### B4. Notification panel + global search - reposition

- Notification panel: **popover, not a right drawer.** ~50% shorter,
  ~25% narrower than the current drawer, rounded corners, anchored to
  start just below the navbar with a small gap, right-aligned.
  `NotificationBell.tsx` -> swap the `Dialog` drawer for a `Popover`
  (same move the global search got). Add **colour**: per-category accent
  (approvals amber, tasks blue, mentions violet, reminders teal, system
  grey), coloured left rule or icon, unread dot in the accent.
- Global search dropdown: same top offset from the navbar as the
  notification popover (align both to one constant).

### B5. Idle timeout

- After N hours of no interaction (mouse / key / route change), warn via
  an in-app toast **and** a Web Notification (`Notification` API, ask
  permission once), with a "Stay signed in" button that pings any endpoint
  to refresh. If ignored for ~60s, call `/logout` and redirect.
- On first login, ask the user their preferred active window: **1 hour or
  3 hours only** (a small dialog, store in `localStorage` +
  `Personalization`). Default 1h.
- New: `Frontend/src/app/hooks/useIdleTimeout.ts` + a provider in
  `AppShell`.

---

## C. My Tasks / task views

- **C1** Sidebar label "Open Tasks" -> "Tasks" (`navigationConfig.ts`).
- **C2** Space between the view tabs (List / Board / Calendar / Gantt) and
  the table below - add `mt-5`, drop the `-mb-px` (this is the WS8 fix
  that regressed; re-apply on `TasksPage.tsx`).
- **C3** List table header columns, in order: **Name, Comments, Tags,
  Assignee, Due date, Priority, Status** (add Comments + Tags columns).
  All cells inline-editable per B1.
- **C4** Calendar view = the Outlook-style layout in the reference:
  a mini month calendar on the **left**, the week/day grid on the right,
  filters in the toolbar. **Remove** "Meet now", "New", "Add calendar",
  "My calendars", meetings. Keep: Today, prev/next, view switch
  (Month/Week/Day - actually wire Week/Day this time or drop them),
  the assignee filter, "Filter applied". This is a real rebuild of
  `TaskCalendarView.tsx`.
- **C5** Left of the list view, for **Department Head / Manager /
  Senior Manager / CEO** only: a **metrics dashboard** rail - big numbers
  + small charts (open / overdue / unassigned / completed this week,
  by-assignee load, by-status split). Concise, value-dense. New
  `Frontend/src/app/components/tasks/TaskMetricsRail.tsx`, gated on role.

## D. Recruitment / offer / hiring

- **D1** Candidate detail drawer (click a candidate in a role):
  - smooth open animation (the dropdown is janky now)
  - Round cards ~**60%** of current vertical size
  - "To schedule" -> smaller, no border, text reflects the real status
    (this row is now effectively a task-list item)
  - Interview name -> a **combobox** with custom add
  - interviewer email auto-set from the chosen person
  - date + time pickers sized down; use the shared date/time control
  - Clear / Reject -> **icons only**, separated by a vertical divider,
    **moved to the card's top-right** (delete the "To schedule" chip that
    is there now; still record the state in the backend)
  - Save -> no border, no background, just the button
- **D2** Forms log (image 2): drop the grey box + border; the "Resend
  form" action becomes coloured text; the status shows the standard
  process pills (**In Progress / Planning / Done**) as configured in the
  backend. Functionality already works - visual only.
- **D3** Candidate cleared all rounds (image 3): two buttons at the
  bottom - "Send offer letter" and "Start onboarding". "Start onboarding"
  label is invisible -> make it white; restyle both buttons.
- **D4** Send-offer drawer (image 4):
  - right drawer, **drag-resizable from the left border**, full height
  - enter CTC -> the **full salary breakdown renders below Date of
    joining** (reuse `OfferLetterForm` / `OfferLetterOutput` maths -
    full-time **CTC basis** and consultant **monthly basis** each have
    their own calc)
  - Proceed / Cancel at the bottom, **full-width row**, icons, no
    background fill except the semantic green / red on the label
- **D5** Offer preview: render the **actual PDF** (the
  `OfferLetterOutput` document - logo, date, body text, structured salary
  table), downloadable from the preview. On "Send", email the candidate
  **and save a copy** (to `generated_pdf_url` / storage) for HR. Drop the
  green gradient summary row.
- **D6** Wire the recruitment `sendOffer` flow through the **same
  generator** as "Create Offer Letter" so both paths produce the identical
  document. Likely: extract `buildPdfBase64` + the salary maths into
  `Frontend/src/app/lib/offerLetter.ts`, call it from both the standalone
  form and the recruitment drawer; upload the PDF to storage; attach to
  the email.
- **D7** When status is **Complete** in either the Offer Letters table or
  the Interview Tracker, the **Onboarding** button activates everywhere it
  appears; clicking it sends the onboarding forms.

## E. Comprehensive audit log

The single biggest new feature. Scope:

- **E1 Capture**: every field change to any employee-linked entity writes
  an `AuditLog` row - actor, target employee, module, entity, field,
  old -> new, timestamp, IP. The inline-edit path (B1) is the main
  producer; also wire the existing service-layer mutations that don't log
  yet.
- **E2 Hierarchical visibility (bottom to top)**:
  - an **employee** sees only their **own** logs
  - a **manager** sees their own + their **direct reports'**
  - a **senior manager / dept head** sees their whole sub-tree
  - the **CEO** sees **everything**
  Implement as an RLS policy on `audit_log` keyed off the reporting tree
  (`Employee.reportingManagerId`), or a scoped query in the controller
  (`getAuditLogs` already department-scopes for non-admin - extend to the
  reporting tree). Prefer RLS for defense in depth.
- **E3 Search + filters**: a dedicated screen (`/audit` or under each
  employee profile) - filter by employee, actor, department, module,
  entity type, field, action, date range, free-text on old/new value;
  sortable, paginated.
- **E4 Export**: CSV / XLSX of the current filtered view.
- Schema: `AuditLog` likely needs `targetEmpno`, `fieldName`,
  `entityType`, `entityId`, `ipAddress` columns (additive migration,
  RUNBOOK section 5). Index `(targetEmpno, createdAt)` and
  `(department, createdAt)`.

## F. Onboarding page

- **F1** As soon as forms are sent: rename the **Stage** column to
  **Status**, and show the latest update inside it ("Forms sent",
  "ESI submitted", ...). Add a **Progress bar** column to its right.
- **F2** New column after Candidate: **Role & Department Manager**
  (autofilled from the candidate / role data).
- **F3** **Autosave every 2 minutes** on every onboarding form (public +
  HR side) to `localStorage` keyed by form token, restored on reopen.
- **F4** Remove the "Candidate onboarding link generator" section (image)
  once the recruitment "Start onboarding" path (D7) covers it.
- **F5** The records table (form-fill status): show **only the status
  pills**; a **three-dot** menu at the end of each row listing every
  document the candidate has filed; per document, an **Eye (review)** and
  a **Download** icon at the row's right end. Right-click a form cell ->
  a small side popover to preview / download that one form.
- **F6** "Review" / preview of a submitted onboarding form -> the shared
  right drawer (B3), system-themed, drag-resizable. Not the current modal.
- **F7** PDF review / download: style the in-browser PDF viewer chrome to
  the system theme where we can (a wrapper toolbar with our Download /
  Close / zoom; the actual render stays the browser's `<embed>`/pdf.js).
- **F8** "Approve and route to CEO" (image) -> relabel to **"Send for
  approval"** with a paper-plane icon. Autofill candidate + role details
  from the uploaded data. **HR sets the system role earlier in the flow**,
  and it is **never shown to the candidate**. This step is **HR's work,
  not the CEO's** - drop the "route to CEO" framing and the employee-number
  field (the EMPNO is generated only when the full onboarding completes and
  the master record is saved). WS2 of the earlier UX plan already moves the
  role picker into the per-candidate approve step - align with that.
- **F9** Search bar on the onboarding records (image 5); **remove** the
  global "System role (login)" + "Login email" strip (it becomes the
  per-candidate control from F8 / WS2).

## G. Messaging categories

- The composer offers post types: **Message, Announcement, Discussion,
  Idea, Update** (image). Also accept typing `#announcement <name>` inline.
- A post of type X notifies the team; recipients get it filed under a
  matching notification category. Add **Announcement / Discussion / Idea /
  Update** to the notification categories if absent (today:
  mentions / approvals / reminders / tasks / system) - either 4 new
  categories or one "posts" category with a sub-type. Colour them (B4).
- Backend: `channelMessage` gets a `postType`; the fan-out creates
  notifications of the right type.

## H. Drawing Register = task parity

- The Drawing Register table gets the **same** component + behaviour as
  the task list (B1): add rows inline, sub-rows / sub-tasks, inline edit
  every cell, the shared action-icon vocabulary.
- Restyle the Drawing Register table to the shared system (it is one of
  the inconsistent ones today).

---

## Suggested order

1. **B1 + B2 + B3** (design-system foundation) - nothing else looks right
   without it, and it removes most of the per-screen visual asks.
2. **A2/A3 follow-ups** (standalone-offer linkage; idle timeout B5).
3. **D** (recruitment / offer flow) + **D6/D5** (offer letter generator
   reuse) - highest user pain.
4. **F** (onboarding) - depends on D.
5. **E** (audit log) - large, self-contained, do as its own epic.
6. **C4/C5** (calendar rebuild, metrics rail), **G** (messaging), **H**
   (drawing register) - independent, any order.

Each of B/C/D/E/F/G/H is its own branch + PR. Do not batch them.
