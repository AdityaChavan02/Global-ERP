# Status of everything you asked for, 18 Nov to 9 Dec 2026

Checked on 9 Dec 2026 against the code, the live database and the saved history of your 311 messages
(`MY-REQUESTS-LAST-3-WEEKS.md`). Message numbers below, like #180, point to that file.

**How to read the levels**
- **Done**: found in the code (and, where it is data, in the live database). Not opened in a browser by me today.
- **Thin**: the code exists, but it has little or no real data behind it, or only part of what you described.
- **Not done**: nothing in the code for it.
- **Dropped**: you cancelled it in a later message.

**What this check can and cannot say.** I read the code and the live database. I did not click through the app. Many of your
requests are about how a screen looks or feels (spacing, colours, smoothness). For those, "Done" means the change was made,
not that it looks right. That needs your eyes on the live site.

---

## 1. Not done or only partly done (these are the items to complete)

| # | What you asked | Level | What exists today | What is missing |
|---|---|---|---|---|
| 1 | Move every table to TanStack with the shared look (#180, #181, #182, #193, #250, #256) | **Thin** | 11 of about 42 HR screens use the shared table (Access & Roles, Advances, All Reviews, Arrears, Leave, Leave Management, Overtime, Payslip Generation, Performance, Reimbursement, Unassigned people). | 32 HR screens still use the old table, for example Attendance, Employee Records, Documents, Grievance, Induction, Recruitment (3 screens), Salary and Payslips, Salary Decisions, Team Reviews, Training, Biometric Devices, Phone Punch Admin, Punch Places, Policy Config, Company Settings, HR Dashboard, Management Insights, Assets (4 screens), Offer Letters, Onboarding, Manpower. Another 28 screens from the older non-HR dashboards (finance, project, export and similar) also still use it. |
| 2 | Insights that collapse on every page (#253, #258) | **Thin** | 16 screens have the collapsible Insights block. | The other table screens do not. Asset pages were asked for specifically (#258). |
| 3 | Tally connector, "the main thing" (#107, #110) | **Not done** | Research and discussion only. | Nothing is built. Real work: a TallyPrime XML export of payroll and payments, and a small bridge on the PC that runs Tally. |
| 4 | Post-quantum encryption, several methods (#107, #134) | **Not done** | Nothing in the code or the docs. | Nothing is built. Honest scope: your browsers and Google's servers may already negotiate a post-quantum key exchange on their own. Encrypting stored files and fields with ML-KEM is a separate piece of work and is not started. |
| 5 | Time spent at an outside place, stops 50 m away, trips between places (#96, #160, #164) | **Thin** | A presence table exists and location is read while the punch page is open. | The presence table has **0 rows**, so it has never produced data. A web app cannot track location in the background, so the "leaves the place" stop only works while the page stays open. A real fix needs the native phone app. The multi-place trip logic you described is not built. |
| 6 | "Hundreds" of abuse hypotheses and bullet-proofing for phone punch (#96) | **Thin** | A hypotheses document exists, and failed tries are logged for HR (`hr_phone_attempts`). | I did not count the hypotheses against your "100s", and the live use is small: 8 punch records and 5 face profiles. |
| 7 | Asset management: master, sub-parts, maintenance, OCR, consumables, dashboard (#74, #162, #165, #166, #168, #171, #172, #194, #258) | **Thin** | The screens, routes, part history, invoice reading (in the browser and on the server) and maintenance log are in the code. | The live database has **0 assets**, so none of it has been used or tested with real data. The OCR accuracy has not been measured on real invoices. Whether you can choose who sees the Assets menu (#194) is not checked. |
| 8 | Full two-way control of the eSSL terminal from the product (#239, #240, #241, #287 to #291) | **Thin** | Add, rename and delete are built through the office agent, and delete runs automatically when someone is removed. | **No command has ever completed.** The 23 queued removals are still waiting, because the agent on the office PC is an old version. Blocking eTimeTrack from changing the terminal (#241) is not done. Push over the internet was tried and shelved for this company. |
| 9 | Policy Configuration laid out as a two-column list, short one-line text, Save at top right (#194) | **Not verified** | A Biometric tab and the minimum-hours settings are there. | I cannot confirm the layout from code. One old-style table remains on that screen. |
| 10 | Full-year holiday calendar in one view, April to March (#129) | **Not verified** | A holiday calendar and a financial-year helper exist. | Needs a look on screen. |
| 11 | PF ceiling update (#120) | **Waiting on you** | The rule is set up to take a new ceiling. | You said it comes later. |
| 12 | Check that nothing is left without a reporting manager (#142, #156, #196) | **Check** | 3 of 51 active people have none (probably the three directors). | Confirm that is only the directors. |

---

## 2. Done (found in the code or database)

| Area | What you asked | Evidence |
|---|---|---|
| **Night-shift punches** | Punch-out belongs to the previous day; 45-day lookback; no day or night label (#206, #209, #216, #219, #221 to #227, #274, #276) | Code, tests, live data fixed for Ramesh and Sanjay (EMP127, SHV-012). |
| **Attendance rules** | 11:30 rule replaced by the "half the shift plus 1 hour, once a month" rule; minimum hours configurable (#210, #214, #241) | Settings present in policy config and code. |
| **Overtime** | Only after working hours; 30-minute minimum; only people Finance chooses; Tipanna 10 h, Prasad 8.5 h (#84, #118, #119, #217, #251) | `overtime_eligible` is on for exactly those two, thresholds 10 and 8.5; `payroll.overtime.minimum_minutes = 30`. |
| **Contractors** | Diwali, 26 Jan and 15 Aug holidays; Thursday rules; 95% attendance for the Diwali pay; OT above 8 h (#112, #115, #117, #120) | `contractorHolidays.ts` and payroll rules. |
| **Payslips** | Regenerated; own bank details visible; December hidden until after the 5th; confirm and generate in one panel with review before sending (#104, #109, #120, #196, #205, #242) | `payslipRelease.ts`, `PayslipMailPanel.tsx`. The rule that the Send button stays off until every payslip is reviewed was not checked. |
| **Leave** | Unpaid leave when earned leave runs out; carry-forward; register sheets (PL, leave sheet, arrears sheet) (#183, #187, #191) | Code in leave and attendance services. |
| **Access and Roles** | Simpler layout; sign-in number comes from the personal mobile; reset PIN; Edit team (own row and team only); directors with no employee number, renamed DIR001 to DIR003 (#140 to #142, #147, #156 to #158, #175, #178, #190, #192, #294, #295, #297, #299) | Live database shows DIR001 to DIR003. Edit team deployed today. |
| **Employee Master edit** | Mandatory fields; emergency contact in its own section with a relation dropdown; structured address; draft saving; company number; multiple departments; photo, with click-to-enlarge; field search (#196, #200, #203, #273, #282, #284) | Found in `EmployeeEditDrawer.tsx`. Photo popup and field search deployed today. |
| **Unmapped device people** | Show every punch even without a profile; assign from the attendance table; hide management (#224, #228, #229, #237, #238) | `UnassignedDevicePeople.tsx`. |
| **Audit log** | Full audit, filters, side panel, names not codes, archive job (#207, #208, #281) | Redesigned and deployed today; `auditArchive.job.ts`. |
| **Payroll and leave screens** | Header rearrangements, Advances table, Reimbursement panel, Salary Decisions, Manpower, Recruitment tracker with time to fill (#242, #250, #262 to #264, #278 to #280) | Code present; time to fill only fills for roles closed from now on (all 4 existing roles are open). |
| **Attendance table** | Full-height tables, three-dot menu, company colours (darker today), date controls beside search, regularised time in yellow, delete a regularisation with a reason (#211, #215, #248, #272, #275, #277, #278, #283) | Code present; colours deployed today. |
| **Drawers** | Open at 30% width, slow slide, left bar collapses (#177, #179, #275) | Code present. |
| **Wording and menus** | Kinder wording list applied; Settings renamed Preferences; MyHR under the profile; Audit Logs and Help moved (#261, #265, #266, #268, #269) | `product-voice.md`, `copy-review.xlsx`, "Preferences" in the code. |
| **Speed** | Lazy loading; faster saves (#268, #273) | 188 lazy loads. A real before and after number was not measured. |
| **Phone punch camera** | Auto-capture, no head turns, dim-light help, error log for HR (#71, #73, #85, #96) | `hr_phone_attempts`, camera changes in the change log. |
| **Hosting and security plan** | Firebase, Cloud Run, Supabase; free-tier and cost answers; secrets in Google Secret Manager; Google Maps; artifact clean-up (#1 to #68, #78 to #83) | Live on `hr.enggclusterpune.com`. Image clean-up runs after each deploy. |
| **Charts** | Better chart library and management insight numbers (#99, #159) | Recharts and Management Insights in the code. |
| **November cross-check** | Contractor sheets cross-checked (#239, #241) | `docs/November-2026-contractor-crosscheck.xlsx`. |

---

## 3. Dropped by you

- Full UI redesign with the Impeccable skill, UI Layouts, BoardUI components, and Vercel UI SDK (#134, #143, #144, #145). You cancelled it in #137 to #139 and #167. The branch was deleted.
- Putting the punch agent online (#246): answered; the terminal must be reached from the office network unless it can push, and this one cannot.
- Direct push from the terminal to the product for this company (#300 to #310). Built, then switched off at your request. The code stays inactive.

---

## 4. What I would do next, in this order

1. **Run the terminal removals**: update the agent on the office PC. It unblocks #8 and clears the 23 waiting entries.
2. **Finish TanStack across the 32 HR screens** (#1), a few screens at a time, with a deploy after each batch.
3. **Insights on every table screen** (#2), done together with step 2 so each screen is touched once.
4. **Test assets with real data** (#7): enter five or six real assets and invoices, so we find what breaks.
5. **Phone-punch time at place** (#5): decide whether to build the native phone app, because the web app cannot do the background part.
6. **Tally connector** (#3) and **post-quantum encryption** (#4): both are new builds. Tell me which matters first.
7. **A screen-by-screen look** at the design items marked "not verified" (#9, #10), with you looking at the live site.
