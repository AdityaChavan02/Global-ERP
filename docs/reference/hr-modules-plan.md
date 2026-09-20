# HR modules build plan — Recruitment, HR Dashboard, Exit, IT Asset, plus the UI-fix batch

Status: 2026-09-03. Agreed order (user, this session): features first (HR
Dashboard + Recruitment/Interview + Exit forms + IT Asset), then the UI-fix
batch, then one merge to `main`. Interview Tracker gets new tables, built on
the local scratch DB (`:55432`, `prisma db push`), handed to the user as one
PowerShell block to apply to prod per `docs/official/RUNBOOK.md` §5.

Source forms supplied by the user (in `docs/reference/hr-forms/`, later renamed to drop the
old company prefix):
`Interview Application Form`, `Interview Feedback`,
`Employee_Exit_Checklist`, `Employee_Exit_Interview`,
`Employee_Handover`, `Employee_No_Dues_Clearance`,
`Official_Full_and_Final_Settlement_Form`, `Employee_IT_Asset_Issuance`.

## What already exists (build on, do not rebuild)

- **Candidate form pattern**: `OnboardingSubmission` / `ESISubmission` /
  `EPFSubmission` / `NominationSubmission` (schema) + `formSubmissionRoutes.ts`
  (`/api/forms/<type>/submit|:id|status`) + `formSubmissionController.ts`
  (plain `PrismaClient`, public submit) + `CandidatePortal.tsx`
  (`/candidate-portal?candidateId=`) + `/esi-form` `/epf-form`
  `/nomination-form` public pages.
- **Offer letters**: `OfferLetter` model, `offerLetterRoutes.ts`,
  `hrms/OfferLettersHrms.tsx`, `sendOfferLetterEmail`.
- **Employee approve**: `POST /api/employee/approve` (promotes a candidate to
  the `Employee` master). Backlog item 7 adds a System Role dropdown here.
- **Mail**: `sendEmail({ to, subject, html, from })` (Graph API) in
  `mailService.ts`; `getSenderEmailForDepartment`; links use
  `req.get("origin") || process.env.CLIENT_URL`.
- **Exit**: `exitRoutes.ts` (`/api/exit/clearance`, `/api/exit/feedback`,
  HR-only), `exitController.ts`, `hrms/ExitFormHrms.tsx`,
  `hrms/ExitFeedbackHrms.tsx`.
- **IT asset**: `AssetAssignment` + `ITAssetDetail` models,
  `hrms/ITAssetFormHrms.tsx` (route `/hrms/it-assets`).
- **Nav**: `navigationConfig.ts` -> `HR_MANAGEMENT_GROUPS: NavGroup[]`,
  rendered by `LeftSidebar.tsx` `NestedCollapsibleNavGroup` (group -> items,
  one level). Groups today: Onboarding, Employment, Exit Process.
- **Charts**: `components/ui/chart.tsx` (Recharts wrapper, token colours via
  `var(--chart-N)`).

## The lifecycle this builds (front half is new, back half exists)

```
prospect (HR: name + email + position + dept)
  -> Interview Application Form emailed  -> candidate fills -> stored, logged
  -> Round 1  (HR assigns interviewer + date/time)
       -> Interview Feedback Form emailed to that interviewer -> fills -> stored
       -> HR marks round Cleared -> Round 2 unlocks   (same for Round 3)
  -> all 3 rounds Cleared -> Offer Letter extended at agreed CTC   [existing flow]
  -> offer accepted -> onboarding form links sent                  [existing CandidatePortal]
  -> candidate completes onboarding -> HR approves w/ System Role  [existing approve + item 7]
  -> Employee master record created
```

---

## Phase A — HR Dashboard + Master Employee cleanup   (no DB change)

1. `components/hrms/HRDashboard.tsx`, route `/hrms/dashboard`. Nav: new item
   `HR Dashboard` at the top of the `Onboarding` group (or a new `Overview`
   group), `visible: isHr`.
2. Move **Employee Status** (pie) and **Department Headcount** (bar) out of
   `AdminDashboard.tsx` `tab === "master"` (lines ~1078-1133) into HRDashboard.
   Delete the `my-6` analytics grid from the master tab entirely.
3. HRDashboard content: headcount stat row (total / active / joined this
   month / exits this month / pending onboarding / pending approvals),
   Department Headcount bar, Employee Status donut, and once Phase C lands, an
   Open Positions / pipeline strip from `RecruitmentCandidate`.
4. All chart text uses `var(--chart-N)` / token colours, legible in both
   themes (NFR-RPT.1).
5. Gates: `tsc -b`, `vite build`, `eslint`. Commit.

FR touchpoints: FR-11.1.* (HR module). New: FR-11.1.15 HR Dashboard.

---

## Phase B — Recruitment schema + backend   (the one prod migration)

### New tables (schema.prisma)

```
model RecruitmentCandidate {
  id            String   @id @default(uuid())
  name          String
  email         String
  phone         String?
  positionTitle String
  department    String?
  source        String?   // Referral | Job Portal | Consultant | Walk-in | Other
  stage         String    @default("Applied")
    // Applied | Screening | Interviewing | Offer | Onboarding | Hired | Rejected | Withdrawn
  expectedCtc   String?
  offeredCtc    String?
  notes         String?
  createdBy     String    // HR EMPNO
  onboardingCandidateId String?  // -> OnboardingSubmission.id when onboarding starts
  employeeId    String?          // EMPNO once hired
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  rounds        InterviewRound[]
  submissions   RecruitmentFormSubmission[]
  @@index([stage]) @@index([email]) @@map("recruitment_candidates")
}

model InterviewRound {
  id            String   @id @default(uuid())
  candidateId   String
  candidate     RecruitmentCandidate @relation(fields:[candidateId], references:[id], onDelete: Cascade)
  roundNumber   Int       // 1..3
  kind          String?   // HR | Technical | Final (default from roundNumber)
  interviewerEmpno String?
  interviewerName  String?
  scheduledAt   DateTime?
  mode          String?   // In-person | Video | Phone
  status        String    @default("Locked")
    // Locked | Pending | Scheduled | Completed | Cleared | Rejected | Cancelled
  outcome       String?   // Selected | Hold | Rejected
  feedbackSubmissionId String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@unique([candidateId, roundNumber]) @@map("interview_rounds")
}

model RecruitmentFormSubmission {
  id            String   @id @default(uuid())
  candidateId   String
  candidate     RecruitmentCandidate @relation(fields:[candidateId], references:[id], onDelete: Cascade)
  formType      String    // interview_application | interview_feedback
  roundId       String?   // feedback: which round
  token         String    @unique   // emailed link
  recipientEmail String
  recipientName  String?
  status        String    @default("Sent")   // Sent | Opened | Submitted | Expired
  formData      Json?
  sentAt        DateTime @default(now())
  submittedAt   DateTime?
  expiresAt     DateTime?
  @@index([candidateId]) @@index([token]) @@map("recruitment_form_submissions")
}
```

### RLS (`prisma/rls/config.ts` + regenerate + `RLS_apply.sql`)

- `recruitment_candidates`, `interview_rounds`: `rls.is_hr() OR rls.is_admin()`
  for select/insert/update/delete. Interviewers do NOT get row access; they
  only ever touch the public token form.
- `recruitment_form_submissions`: same HR/admin policy for the authenticated
  routes. The public submit path uses a **separate unauthenticated controller
  with a plain PrismaClient** (same pattern as `formSubmissionController`),
  matched on `token`, so RLS never applies to it.
- After `config.ts` edit: `npx tsx prisma/rls/generate.ts` then `--check`
  (rule count must equal schema table count) per RUNBOOK §5.8.

### Backend routes (`recruitment.routes.ts`, mounted `/api/recruitment`, HR-only)

```
GET    /candidates                       list (filter by stage/search)
POST   /candidates                       create prospect {name,email,position,dept,source}
GET    /candidates/:id                   full detail incl rounds + submissions
PATCH  /candidates/:id                   stage / ctc / notes
POST   /candidates/:id/application-form  create token + email the interview application form
POST   /candidates/:id/rounds/:n/schedule   {interviewerEmpno, scheduledAt, mode}
POST   /candidates/:id/rounds/:n/feedback-form  create token + email feedback form to the interviewer
POST   /candidates/:id/rounds/:n/outcome    {outcome} -> Cleared unlocks round n+1; Rejected closes candidate
POST   /candidates/:id/extend-offer      pre-fills the existing offer-letter flow with offeredCtc
POST   /candidates/:id/start-onboarding  creates the OnboardingSubmission + sends candidate portal links
GET    /stats                            counts: conducted / scheduled / by-stage (for HR Dashboard + Recruitment header)
```

Public (no auth, plain PrismaClient, `publicRecruitmentForm.routes.ts`):
```
GET  /api/public/recruitment-form/:token     form metadata + candidate name + prefill
POST /api/public/recruitment-form/:token     submit formData -> status Submitted, submittedAt
```

Creating a candidate seeds 3 `InterviewRound` rows (round 1 `Pending`, 2 and
3 `Locked`).

### Deliverable to the user

`migration.sql` (guarded: `CREATE TABLE IF NOT EXISTS`, all columns
nullable/defaulted, FKs in a `DO $$` guard) + `RLS_apply.sql` + a single
PowerShell block: backup -> apply both -> record in `_prisma_migrations` with
the git-blob checksum -> `prisma migrate status` green.

---

## Phase C — Recruitment frontend

Nav: new group **Recruitment** in `HR_MANAGEMENT_GROUPS` (after Onboarding):
- `Interview Tracker` -> `/hrms/recruitment` (candidate pipeline + rounds)
- `Interview Applications` -> `/hrms/recruitment/applications` (send + log table)
- `Interview Feedback` -> `/hrms/recruitment/feedback` (send + log table)

(Applications + Feedback can be tabs inside one page if that reads cleaner;
decide during build. The user said "inside the onboarding section" for the
application form log — a tab on the Onboarding page is acceptable too.)

1. `hrms/RecruitmentTracker.tsx` — table/board of `RecruitmentCandidate` by
   stage. Row expands to the 3-round strip: per round, interviewer picker
   (reuse the task assignee `directory` endpoint or an employee search),
   date-time (`DatePicker` + time), mode, status chip; round 2/3 visually
   locked until the prior is Cleared; "Send feedback form" per completed
   round; header counts (interviews scheduled / conducted / candidates in
   pipeline). "Extend offer" button appears when all 3 Cleared ->
   deep-links the offer-letter page prefilled. "Start onboarding" appears
   after offer -> calls `/start-onboarding`.
2. `hrms/InterviewApplications.tsx` — "Send application form" (name + email),
   then a log table (candidate, sent, status Sent/Opened/Submitted, view).
3. `hrms/InterviewFeedback.tsx` — pick a candidate + a completed round + an
   interviewer email, send; log table of feedback submissions.
4. Public pages: `/interview-application?token=` and
   `/interview-feedback?token=` — render the two forms (fields transcribed
   from the organization's docs), submit to the public endpoint, show a done state.
   Always light (same rule as Login).
5. All list views: surgical updates, no full-table reload on a mutation
   (the Phase E pattern, applied here from the start).
6. Gates + commit per screen.

Forms, field-for-field, come from `docs/reference/hr-forms/`. Interview
Application = sections 1-9 of that doc. Interview Feedback = the 10 criteria
(5-point) + recommendation + HR-use block.

---

## Phase D — Exit process forms + IT Asset Issuance

Nav changes in `navigationConfig.ts`:
- `Exit Process` group: keep `Exit Clearance`, `Exit Feedback`; add
  `Handover`, `No Dues Clearance`, `Full & Final Settlement`.
- Move `IT Asset` from Exit Process to the `Employment` group, relabel
  `IT Asset Issuance`, point at the issuance form.

Backend: extend `exitRoutes.ts` / `exitController.ts`. One `ExitCase` per
separating employee is cleaner than four parallel tables:

```
model ExitCase {
  id            String @id @default(uuid())
  employeeId    String            // EMPNO
  employeeName  String
  designation   String?
  department    String?
  dateOfJoining String?
  lastWorkingDay String?
  reason        String?
  checklist     Json    // the 8 exit-checklist activities {activity,owner,done,remarks}
  handover      Json    // project / task / document / system-access handover tables
  noDues        Json    // department clearance + assets returned + finance clearance
  settlement    Json    // F&F earnings/deductions + net + mode
  status        String @default("Open")   // Open | InProgress | Cleared | Settled | Closed
  createdBy     String
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@map("exit_cases")
}
```

The existing `ExitClearance` / `ExitFeedback` stay; `ExitCase` is the
umbrella that the checklist / handover / no-dues / settlement tabs write to.
RLS: `rls.is_hr() OR rls.is_admin()` (+ Finance read for the settlement/
no-dues finance sections — decide during build).

IT Asset Issuance: `AssetAssignment` + `ITAssetDetail` already model it.
`hrms/ITAssetFormHrms.tsx` becomes the issuance form (laptop + mobile
sections from the doc, T&C acknowledgment text, HR-use return block). No new
table needed; add columns to `ITAssetDetail` only if the laptop/mobile spec
fields do not fit `description`/`software` JSON (they can, use JSON).

Friction reduction: when HR approves a new employee, auto-create the
`AssetAssignment` shell and a draft `ExitCase` is NOT created (only on
separation). Pre-fill every form's employee-detail block from the `Employee`
record. Interview Application pre-fills nothing (external candidate). Exit
forms pre-fill everything from `Employee`.

Migration + RLS: fold `ExitCase` (+ any `RecruitmentCandidate` follow-ups)
into the **same** Phase B migration folder if Phase B has not been applied
yet; otherwise a second folder. One prod apply if possible.

---

## Phase E — UI-fix batch (after features, before the merge)

1. **Login always light** — `Login.tsx` effect: strip `dark` from
   `documentElement` on mount, restore on unmount. Public form pages too.
2. **No full-UI refresh on save** — the `load()` + `setLoading(true)` +
   refetch-after-mutation pattern (~26 files). Add `load({ silent })`; on a
   mutation call `load({ silent: true })` so the table keeps its rows during
   the background refetch. Optimistic local update where cheap. Start:
   `DrawingRegister.tsx`, then sweep.
3. **Animations / jank** — `theme.css`: remove the two universal
   `* { transition: … !important }` rules; make `.theme-transition` transient
   (provider adds it to `documentElement` for ~300ms on `setTheme`, not
   always-on in `App.tsx`); drop `.dark * { border-color: !important }`. Keep
   per-primitive `transition-colors`. Durations: `--dur-fast 120 / base 200 /
   slow 320` already defined, use them.
4. **Black input boxes** — dark `--input` is `#171717` (= page bg). Lighten to
   a visible field (`#242424`-ish, distinct from `--card`); make the inline
   table-cell inputs read as inputs (subtle border/underline on rest, not a
   filled block); every input gets a meaningful `placeholder`.
5. **Tables fit width, scroll inside only** — every table wrapper:
   `min-w-0` on the flex/grid ancestor chain + the scroll container is
   `overflow-x-auto` and never lets the page scroll sideways. Audit the 92
   `overflow-x-auto` sites; the page-level horizontal scroll in the user's
   second screenshot is a missing `min-w-0` on an ancestor.
6. **Em dashes** — sweep `—` AND the mojibake `â€”` / `â€¦` (Windows-1252
   double-encoding, present in `AdminDashboard.tsx` etc.) from product copy in
   `Frontend/src`. Not PDF facsimiles. 405 lines / 62 files.

Then: `tsc -b` + `vite build` + eslint, and merge `feat/project-centric-rbac`
to `main`.

## Open calls made (change any time)

- Interview link = opaque `token`, not the guessable `candidateId` the
  existing candidate portal uses.
- 3 rounds fixed (HR / Technical / Final) — not configurable.
- One `ExitCase` JSON umbrella rather than 4 tables.
- IT asset spec fields go in `ITAssetDetail` JSON, no column adds.
- Recruitment is HR/Admin only in RLS; interviewers interact only through the
  tokenised public form (no login needed).
