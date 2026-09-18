# Hiring pipeline epic - offer to agreement to master to login

Captured 2026-09-03 from the user's brief. Build order: **after** Phase 2b
(form PDFs) and Phase 3 (Notifications + Reminders). Decisions locked with
the user are marked [D].

## The end-to-end flow

```
interview: 3 rounds cleared
  -> HR clicks "Send offer letter" on the Interview Tracker
       -> offer letter generated (reuse OfferLetterOutput / hrDocumentBuilders)
       -> PREVIEW shown to HR
       -> on HR confirm: emailed directly to the candidate, with an acceptance link
  -> candidate opens the email, token page shows the offer letter + Accept
       -> candidate Accepts: typed name + "I accept" consent + server timestamp + IP  [D: typed-name e-signature]
       -> written to an immutable audit log (AuditLog, moduleName "OfferAcceptance")
       -> candidate now appears in the ONBOARDING tab table
            (filter: "Offer accepted, not onboarded")
  -> HR clicks "Start onboarding" on that row
       -> the full onboarding package (onboarding info + ESI + EPF + Nomination
          links, the current "Generate Package" bundle) is emailed to the
          candidate, pre-filled from what is already in the DB
  -> candidate fills every onboarding form and submits
       -> row moves to "Submitted, pending HR approval"
  -> HR reviews and approves
       -> row moves to the new AGREEMENTS tab (sidebar item inside Onboarding,
          same search + table layout)
       -> employment agreement generated in the organization's format (downloadable)
  -> agreement routed to the CEO for signature
       -> CEO approves: digitally signed with CEO name + signature line + timestamp
  -> agreement sent to the candidate for signature
       -> candidate signs (typed name + consent + timestamp + IP)
       -> fed back into the DB; HR sees "signed by both"
  -> both signatures present
       -> employee registered in the Master Employee DB with all details
       -> login User created (existing companyEmail + approve flow)
       -> credential delivery job releases the login ON/AFTER the joining date
          (existing credentialDelivery.job.ts)
  -> on first login the user gets their department
       -> sees every project the department is working on
```

## CEO role  [D]

Not a new enum value. **CEO = a MANAGEMENT-role user with an `is_ceo`
designation** (boolean on `User`, or `PolicyConfig` key `ceo_empno` - decide
during build; a boolean column is simpler for RLS). The CEO:

- signs employment agreements (the only approver for that step)
- gets a **CEO dashboard** (pending agreement signatures, company headcount,
  company-wide project status)
- has deeper access than `SENIOR_MANAGER` - company-wide project and people
  visibility, above the department scope
- `rls.is_ceo()` helper: `role = MANAGEMENT AND <is_ceo designation>`

## Data model additions

- **`OfferLetter`**: `+ acceptance_token`, `+ accepted_at`, `+ acceptance_name`,
  `+ acceptance_ip`, `+ sent_at` (some exist). Or a sibling `OfferAcceptance`.
- **`Agreement`** (new): `id`, `onboardingCandidateId`, `employeeId?`,
  `status` (DraftPendingHr | HrApproved | CeoSigned | CandidateSigned | Completed),
  `companyData` Json (letterhead fields), `pdfUrl?`,
  `hrApprovedBy` / `hrApprovedAt`,
  `ceoSignedBy` / `ceoSignedAt` / `ceoSignatureName`,
  `candidateSignedAt` / `candidateSignatureName` / `candidateSignatureIp`,
  `token` (candidate signing link), timestamps. `@@map("agreements")`.
  RLS: HR/Admin + `rls.is_ceo()` read/write; candidate signs via the public
  token path (bypass client).
- **`User`**: `+ is_ceo Boolean @default(false)` (or the PolicyConfig route).
- **Audit**: reuse `AuditLog` for every signature event
  (offer acceptance, CEO signature, candidate agreement signature).
- **`OnboardingSubmission`** / **`RecruitmentCandidate`**: the accepted-offer
  link already exists via `onboardingCandidateId`; add an `offerAccepted`
  view/derived state so the Onboarding tab can filter.

## Migrations (one bundle, RUNBOOK section 5)

1. `Agreement` table + RLS_apply.sql (HR/Admin + is_ceo).
2. `OfferLetter` acceptance columns.
3. `User.is_ceo` column (or the PolicyConfig key - no migration then).
   No enum change, so no 2-folder split.

## Frontend

- **Interview Tracker**: "Send offer letter" -> preview dialog -> confirm/send.
- **Offer acceptance page** `/offer/:token` - public, always light, shows the
  offer letter, Accept with typed name + consent.
- **Onboarding tab**: status filter incl. "Offer accepted, not onboarded";
  "Start onboarding" button per row; the main-area form restyled to match the
  other HR tabs (tokens + typography classes, no Montserrat / ad-hoc sizes).
- **Agreements tab** (new, inside Onboarding group): same search + table shell;
  row shows agreement status; "Approve + route to CEO" for HR.
- **CEO dashboard** + a "Pending agreements" queue with a sign action.
- **Agreement signing page** `/agreement/:token` - public, candidate signs.

## Out of this epic (separate, noted in the matrix)

- **Cross-department + cross-sub-department task coordination**: any department
  or sub-department can assign tasks to any other; users can self-assign.
  Design department needs inter-sub-department coordination specifically.
- **Automatic task creation**: pending action items (approvals awaiting you,
  forms to review, agreements to sign, reminders due, assets to return, a
  round to schedule) auto-create a task in the owner's list, across all
  departments. The user can still edit the deadline and priority. Dedupe so
  the same pending item never spawns twice.
