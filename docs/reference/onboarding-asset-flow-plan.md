# Onboarding -> agreement -> policy -> account -> IT asset -> issue tracking

Status: PLANNED. Not started. Big cross-cutting flow that touches
notifications, tasks/checklists and `schema.prisma` - the exact files a
second agent has open on `feat/ux-refresh` right now - so it is written as
a spec to build once that branch lands, not run in parallel.

The CEO test account it needs is seeded separately:
`rag_backend/prisma/seed-ceo.ts` (this branch). Run it against a LOCAL db,
never prod.

Hard rules (unchanged): plain ASCII everywhere; no AI-sounding copy; no
`Co-Authored-By: Claude` trailer; `rag_backend/.env` is PROD, never
migrate / db push / seed against it.

---

## 1. What the user asked for (the target choreography)

1. HR starts onboarding for a candidate and sends the employment agreement
   for approval.
2. The CEO approves (signs). The status flips back to HR, who sees the
   update.
3. HR sends the organisation policies to the candidate. The candidate
   accepts and applies a digital signature. Each signed policy lands in
   that person's **My HR -> My Documents** as a signed document.
4. On policy acceptance the candidate's Global-ERP **account is created** and
   all their data is stored.
5. HR clicks **Issue IT assets**. A right-side **Assign Asset** drawer
   opens (the admin-portal drawer: draggable + horizontally resizable).
   Most fields are **pre-filled** from the now-created employee record.
   Remaining inputs are dropdowns. HR submits.
6. The request goes to the **Admin** as a notification and becomes a
   **task** for the admin.
7. Admin opens the task, fills the rest (laptop make, serial number,
   expected date, any asset details), and **approves** the assignment.
8. HR gets a notification + a status update: **IT asset issued**, with the
   admin's expected date and asset details.
9. From then on the asset's **time with the employee is tracked**.
10. Any employee (junior through CEO) can **raise an issue** on their IT
    asset. That notification goes to **Admin and HR** and becomes a task
    for both. They coordinate, resolve, and mark it **closed**.
11. On the joining day: a task **"Onboarding - <candidate name>"** is
    created with a template checklist (**order flowers**, **chocolate**),
    and a notification goes to **all employees** to come welcome the new
    joiner at the time HR designates.
12. Asset issuance is used by **both Admin and HR** and shares one database.

---

## 2. What already exists (survey, 2026-09-04)

### Approval / agreement (mostly there)
- `rag_backend/src/services/approvalWorkflow.service.ts`:
  `createApprovalRequest`, `decideApprovalStep`, `resolveApproverCandidates`,
  stage chain, `AlreadyDecidedError` / `SelfApprovalError`. Generic, reusable.
- `rag_backend/src/services/hiringPipeline.service.ts`: agreement lifecycle
  `HrApproved -> CeoSigned -> CandidateSigned` (lines ~165-281). "Only the
  CEO can sign employment agreements" is enforced against `User.is_ceo`.
- `Agreement` model (schema ~908). `Frontend/.../hrms/AgreementsHrms.tsx`
  is the HR + CEO screen. Nav: `/hrms/agreements`, visible to HR or
  `is_ceo`.
- `autoTasks.service.ts` already spawns an `agreement-sign` task
  (`source: agreement-sign:<id>:<empno>`) and an `approval` task per
  pending approval request. `syncApprovals()` reconciles them.

So step 1-2 (HR -> CEO -> back to HR) is **90% built**. Gap: the "status
update visible to HR" is a notification type + the AgreementsHrms UI
reflecting `CeoSigned` promptly.

### Policy documents (partly there)
- `PolicyDocument` + `PolicyAcknowledgment` (schema ~1226-1268).
  Acknowledgment records `contentHashAtAcceptance`, `acknowledgedAt`,
  `ipAddress`, `userAgent`, unique per (policy, employee).
- `Frontend/.../hrms/DocumentsHrms.tsx` (HR side),
  `/hrms/company-policies` (employee side).
- Gaps:
  - No **send policies to a candidate** step (acknowledgment FK is to
    `Employee.EMPNO`, which does not exist until the account is created -
    see step 4 ordering problem below).
  - No **typed digital signature** captured (only a hash-ack). The offer /
    agreement acceptance flow already does typed-name + timestamp
    signatures (see `SendOfferDialog` in RecruitmentTracker) - reuse that
    pattern.
  - Signed policies are not surfaced in **My Documents** as documents.

### Account creation (there, but manual and late)
- `approveOnboardingForm(submissionId, empNo, { systemRole, loginEmail })`
  (adminApi -> backend) creates the `Employee` + the `User` login and
  returns temp credentials. Today HR triggers this manually from the
  Onboarding screen ("Save to Master" / the System-role control - see
  `docs/reference/ux-refresh-plan.md` WS2).
- The user wants this to fire **automatically when the candidate accepts
  the policies**. That is a wiring change, plus it resolves the ordering
  problem: policy acknowledgment needs an `Employee` row, so account
  creation must happen **at or before** policy acceptance, not after.
  Recommended order: agreement fully signed -> account created (employee +
  login, credentials held) -> policies sent to the new account -> on
  acceptance, credentials released / joining tasks fire.

### IT asset issuance (data model there, flow not)
- `AssetAssignment` (schema ~394): one per employee (`employeeId @unique`),
  `status` (Active/Inactive/Returned), `issuanceForm Json` (the whole the organization
  IT Asset Issuance form as JSON, "evolves without a migration"),
  `assignedAt` / `submittedAt` / `updatedAt`. Has `itAssets
  ITAssetDetail[]`.
- `ITAssetDetail` (schema ~413), `GeneralAssetDetail` (~441).
- `rag_backend/src/routes/assetRoutes.ts`:
  `GET/POST /api/assets/assignments`, `GET
  /api/assets/assignments/:employeeId`, `PUT
  /api/assets/assignments/:assignmentId/status`, `DELETE ...`, plus
  `GET/PUT /api/assets/issuance/:empNo` (HR-only).
- `Frontend/.../AssetManagementForm.tsx`, `hrms/ITAssetFormHrms.tsx`,
  `AssetProfile.tsx` (per-asset view), admin portal `AdminDashboard.tsx`.
- Gaps: no **"Issue IT assets" trigger** from onboarding; no **right-side
  drawer** version of the form; no **prefill** from the employee record;
  no **HR-submit -> admin-approve** two-step (today it is a single
  create/update); no **notification + task to admin**; no **notification +
  status back to HR**; dropdown-ise the free-text inputs.

### Issue / grievance on an asset (model there, routing not)
- `Grievance` model (schema ~1270), `hrms/GrievanceHrms.tsx`, nav
  `/hrms/grievance` (HR) + `/hrms/grievance` "Raise an Issue" (employee).
- Gaps: no **asset-linked** grievance category; today grievances route to
  HR only, not Admin; no auto-task for both; no explicit
  open -> resolved -> closed lifecycle tied to the asset.

### Tasks + checklists + notifications (there - and contended)
- `autoTasks.service.ts` (`ensureTask` upsert on `autoSource`, `autoKind`),
  task checklist items (`taskChecklistItem`), `notification.service.ts`
  (typed notifications, categories, `quickDecidable`), quick-decider
  registry (`notificationActions.ts`).
- These are the files the `feat/ux-refresh` agent is actively editing
  (taskMeta, tasksController, tasks.routes, TagsManager, schema). **Do not
  build the task / checklist / notification parts of this flow until that
  branch is merged**, or you will collide.

---

## 3. Gaps to build, by phase

Each phase is independently shippable. Phases 3-6 wait for `feat/ux-refresh`.

### Phase 1 - CEO account + agreement status back to HR  (safe now)
- Seed: `seed-ceo.ts` (done, this branch). User runs it locally.
- `notification.service`: add type `agreement_ceo_signed` -> notify the
  originating HR user when `hiringPipeline.service` sets an agreement to
  `CeoSigned`. Category `approval`.
- `AgreementsHrms.tsx`: show `CeoSigned` state + "signed by CEO on <date>"
  and enable the "send to candidate" action immediately.
- Test: log in as the CEO account, approve an agreement created by
  `hr@example.com`, confirm HR sees the notification and the state flip.

### Phase 2 - policy pack to candidate + digital signature + My Documents  (mostly safe)
- New: `PolicySignatureRequest` (or reuse the form-token pattern from
  `publicRecruitmentFormApi`) - HR selects the active `PolicyDocument`s and
  sends a signing link to the candidate's personal email.
- Candidate signing page (public, token-gated, like the interview forms):
  render each policy, capture a **typed-name signature + timestamp + IP +
  UA** (extend `PolicyAcknowledgment` with `signatureName String?` and
  `signatureType String?` - additive, nullable, one migration).
- On submit: write `PolicyAcknowledgment` rows; if the employee account
  does not exist yet, create it now (Phase 4 wiring) so the FK resolves.
- `DocumentsHrms.tsx` + `/hrms/documents` (My Documents): list signed
  policies as documents (title, version, signed date, download the policy
  PDF + a generated acknowledgment receipt).

### Phase 3 - auto account creation on policy acceptance  (wait for ux-refresh: touches onboarding + account path)
- When the last required policy is signed, call the existing
  `approveOnboardingForm` path (or a new `finalizeOnboarding(candidateId)`
  service) to create `Employee` + `User`, store all onboarding-form data,
  and hold temp credentials for release on the joining date (existing
  behaviour).
- Emit `onboarding_account_created` notification to HR.

### Phase 4 - "Issue IT assets" + Assign Asset drawer  (wait: right-drawer primitive is shared)
- Onboarding screen (post-account): an **"Issue IT assets"** button per
  onboarded employee.
- New `Frontend/.../assets/AssignAssetDrawer.tsx` - the organization's IT Asset
  Issuance form as a right-side `DialogContent resizable` drawer
  (`resizeKey="global-erp.asset.assign.width"`, default ~60vw). Same
  drag-to-resize primitive the PMG project drawer now uses
  (`ui/dialog.tsx`).
- Prefill from `GET /api/employees/:empNo`: name, email, EMPNO,
  department, designation, date of joining, reporting manager.
- Dropdown-ise: asset type, laptop model (from a maintained list / the
  `GeneralAssetDetail` catalogue), mobile model, accessories, location.
  Free text stays only for notes.
- HR submits -> `POST /api/assets/assignments` with `status:
  "PendingAdminApproval"` and the partial `issuanceForm` JSON.

### Phase 5 - admin approval + notifications + task  (wait: notifications + tasks contended)
- On HR submit: `notification` type `asset_issuance_requested` to every
  Admin-department user + `autoTasks` kind `asset-issuance`
  (`source: asset-issuance:<assignmentId>`), assigned to Admin.
- Admin opens the task -> the same `AssignAssetDrawer` in "admin" mode:
  laptop make / serial number / asset tag / expected issue date / any
  `ITAssetDetail` rows. Admin **approves** ->
  `PUT /api/assets/assignments/:id/status` to `Active`, sets
  `assignedAt` / expected date, writes `ITAssetDetail`.
- On approval: `notification` type `asset_issued` to the originating HR +
  the employee; status shown as **IT asset issued** with expected date +
  asset details; `autoTasks` resolves the admin task.
- RLS / route guards: `AssetAssignment` + `ITAssetDetail` read/write for
  **both** `dept-hr` and `dept-admin` (today `/assets/issuance` is
  `hrOnly`; `/assets/assignments` is unguarded - tighten to HR + Admin).

### Phase 6 - asset time tracking + issue lifecycle  (wait: tasks + notifications)
- Tracking: `AssetAssignment.assignedAt` + a `returnedAt` +
  `daysInService` derived; a small "Assets" panel on the employee profile
  and the admin dashboard showing who holds what, since when.
- Raise an issue: on the employee's asset (My Documents / a new "My
  Assets" tile, and the employee profile), a "Report a problem" action ->
  `Grievance` with `category: "IT Asset"` + `assetAssignmentId`.
- Routing: asset grievances notify **Admin and HR**; `autoTasks` kind
  `asset-issue` for both; lifecycle `Open -> In progress -> Resolved ->
  Closed` on the grievance, surfaced on both dashboards.

### Phase 7 - joining-day checklist + all-staff welcome  (wait: tasks/checklist contended)
- On account finalize (Phase 3), `autoTasks` creates
  `"Onboarding - <name>"` (kind `onboarding-welcome`,
  `source: onboarding-welcome:<empno>`), assigned to the onboarding HR,
  due = date of joining, with template checklist items: `Order flowers`,
  `Order chocolate`, `Set up desk`, `Send welcome note`.
- HR sets a **welcome time**; on save, `notification` type
  `new_joiner_welcome` fan-out to **all active employees** ("Join us to
  welcome <name> to <department> at <time> on <date>"). Use a
  broadcast helper (there is a CEO fan-out pattern in
  `autoTasks.service.ts` lines ~74-92 to copy).

---

## 4. Schema changes (all additive, one migration when Phase 2/5 land)

```
// PolicyAcknowledgment
+ signatureName  String?  @map("signature_name")
+ signatureType  String?  @map("signature_type")   // "typed"
+ candidateId    String?  @map("candidate_id")     // pre-account signing

// AssetAssignment
+ status default stays; new allowed values "PendingAdminApproval"
+ expectedIssueDate DateTime? @map("expected_issue_date")
+ returnedAt        DateTime? @map("returned_at")
+ requestedByEmpno  String?   @map("requested_by_empno")
+ approvedByEmpno   String?   @map("approved_by_empno")

// Grievance
+ category           String?  @map("category")     // "IT Asset" | ...
+ assetAssignmentId  String?  @map("asset_assignment_id")
```

No column drops. Follow RUNBOOK section 5 for the prod hand-migration
(backup -> apply -> `_prisma_migrations` row -> `prisma migrate status`
green) once merged.

## 5. New notification types

`agreement_ceo_signed`, `onboarding_account_created`,
`asset_issuance_requested`, `asset_issued`, `asset_issue_raised`,
`new_joiner_welcome`. Register categories in
`notification.service.ts` `CATEGORY_FOR_TYPE`; make the approval ones
`quickDecidable` where an inline approve/reject makes sense
(`asset_issuance_requested` -> admin quick-approve is a good fit).

## 6. New auto-task kinds

`asset-issuance` (admin), `asset-issue` (admin + HR),
`onboarding-welcome` (HR). Add to `autoTasks.service.ts` with `ensureTask`
+ a `sweep()` reconciler, mirroring `agreement-sign` / `approval`.

## 7. Collision map vs feat/ux-refresh

| This flow's phase | Files it must touch | feat/ux-refresh touches them? | Verdict |
|---|---|---|---|
| P1 agreement status | notification.service, AgreementsHrms | no (their onboarding work was WS1/WS2 on OnboardingHrms) | safe now |
| P2 policy signing | new public page, DocumentsHrms, PolicyAcknowledgment schema | schema.prisma yes (uncommitted) | wait for merge, then rebase schema |
| P3 auto account | onboarding service, adminApi path | OnboardingHrms yes | wait |
| P4 asset drawer | ui/dialog resizable, new AssignAssetDrawer, assetRoutes | dialog.tsx / useHorizontalResize likely (their resizable activity column) | wait, reuse their final primitive |
| P5 admin approve | notification.service, autoTasks.service, tasks.routes | tasks.routes + tasksController yes (uncommitted) | wait |
| P6 issue tracking | Grievance schema, autoTasks, notifications | schema + tasks yes | wait |
| P7 checklist + broadcast | autoTasks, taskChecklistItem, notification fan-out | taskMeta + tasksController + TagsManager yes | wait |

Only Phase 1 (+ the CEO seed) is genuinely parallel-safe. Everything else
should land after `feat/ux-refresh` merges so the task / notification /
schema base is stable.

## 8. Test script (once built) - "onboard Asha Rao end to end"

1. Seed CEO (`seed-ceo.ts`) + demo HR/Admin (`seed.ts`).
2. HR (`hr@example.com`): create candidate, send offer, mark accepted,
   start onboarding, send agreement.
3. CEO (`ceo@example.com`): open `/hrms/agreements`, sign. -> HR notification.
4. HR: send policy pack. Candidate opens the link, types name to sign each
   policy. -> account auto-created, `onboarding_account_created` to HR.
5. HR: open the onboarded employee, "Issue IT assets", drawer prefilled,
   pick laptop/mobile from dropdowns, submit. -> Admin notification + task.
6. Admin (`test@example.com`): open the task, fill make/serial/expected
   date, approve. -> HR notification "IT asset issued".
7. Employee (the new account): "Report a problem" on the asset. -> Admin +
   HR notification + task. Both resolve, mark closed.
8. On the joining date: `"Onboarding - Asha Rao"` task exists with the
   flowers/chocolate checklist; all employees got the welcome notification.
