# HR Management Module: requirements status

Source: "HR Management Module Details" (24/11/2026), 62 items. Status as of this build.
Depth: **Deep** = full flow with approvals, records, documents and access rules, tested. **Medium** = works end to end but with gaps. **Surface** = a first version only. **Not built**.

| # | Requirement | Done | Depth | What is there / what is missing |
|---|---|---|---|---|
| 1 | Department-wise requisition by HOD | 90% | Deep | Head raises for own department; HR can raise on behalf |
| 2 | Requirement details (designation, dept, vacancies, reason) | 90% | Deep | All fields, reason list |
| 3 | JD and qualification / experience | 95% | Deep | Text fields and an optional JD file (PDF or Word) on the requisition; the link carries into the recruitment role |
| 4 | Joining date and salary range | 90% | Deep | Needed-by date, salary range |
| 5 | Approval HOD / HR / Director | 85% | Deep | HOD raises, HR approves, director view-only (as decided) |
| 6 | Requisition status tracking | 85% | Deep | Waiting for HR, in recruitment, rejected, closed |
| 7 | Manpower and vacancy reports | 70% | Medium | HR Reports: vacancies per department (asked, with HR, in recruitment, filled, open, oldest open) with CSV; no trend over time |
| 8 | Requisition linked to Recruitment | 95% | Deep | Approval opens the role with pay range, work mode and duties |
| 9 | Candidate registration and database | 80% | Deep | Candidates per role, search, stages |
| 10 | CV upload and candidate profile | 70% | Medium | Candidate uploads CV on the form; no CV parsing or talent-pool search |
| 11 | Interview scheduling and feedback | 85% | Deep | Editable rounds, interviewers (heads, managers), feedback forms, remarks, notes |
| 12 | Candidate status tracking | 80% | Deep | Stages through Offer, Onboarding, Hired, Rejected, Withdrawn |
| 13 | Selection approval HR / HOD / Director | 70% | Medium | Existing final-approval step; salary approval chain added; no HOD sign-off screen |
| 14 | Auto Offer, Appointment, Internship letters | 75% | Medium | Appointment and internship PDF done; offer letter uses the older format (numbered, gated by salary) |
| 15 | Automatic letter number and date | 90% | Deep | ECP/HR/<series>/<year>/<no> for offer, appointment, internship, revision, promotion, certificate, ID card, requisition |
| 16 | Salary, stipend, designation, joining, probation | 80% | Deep | In requisition, role, offer and appointment letters |
| 17 | Previous salary reference with approval | 80% | Deep | Director and finance see previous salary; HR does not |
| 18 | Offer acceptance, joining confirmation | 90% | Deep | Acceptance and onboarding; the candidate can decline on the offer page with a reason (HR is told); HR can also record withdrawals with reasons |
| 19 | Salary revision / increment letter | 85% | Deep | HR quotes, director approves, finance fixes, letter PDF |
| 20 | Promotion letter | 85% | Deep | New designation applied on finance confirmation |
| 21 | Salary revision history | 85% | Deep | HR Reports, Salary history tab: before, after, change %, designation, effective date, letter number, CSV. Finance and director only |
| 22 | Approval workflow for revisions and promotions | 90% | Deep | HR, director, finance; role checks tested |
| 23 | Candidate document upload | 75% | Medium | Existing candidate portal |
| 24 | Document verification and pending tracking | 50% | Surface | Existing onboarding review; no pending-documents dashboard |
| 25 | Auto employee record after selection | 55% | Surface | Existing agreement flow creates the record; some manual steps remain |
| 26 | Separate records: employees, interns, apprentices | 70% | Medium | Intern and apprentice are separate hiring and employment types, with their own appointment letters; employee master filters by type; no separate screens |
| 27 | Employee document storage and download | 80% | Deep | Existing Document Center |
| 28 | Employee ID card with photo | 85% | Deep | Front and back, ECP logo, numbered, issue log |
| 29 | Employee details, dept, designation, manager | 90% | Deep | Existing Employee Master (CTC column removed) |
| 30 | Uniform and safety shoe records | 85% | Deep | Size, issue, replacement due, reminders, manual daily compliance log |
| 31 | Birthday and work anniversary reminders | 70% | Medium | Existing notifications |
| 32 | Email notifications (interview, selection, offer, joining) | 70% | Medium | Role details, application form, appointment letter, payslips by email; interview-scheduled mail not reviewed |
| 33 | Employee dashboard and reports | 70% | Medium | HR summary page: people, hiring, salary decisions, training, induction, uniform and shoes, appraisal; no charts or history |
| 34 | Secure access to records | 85% | Deep | Role checks on every new route, restricted salary views, security headers and rate limits |
| 35 | Induction programme and checklist | 80% | Deep | Editable checklist, owners, due dates, overdue flags, new-joiner prompt |
| 36 | Training calendar and annual plan | 65% | Medium | Plan year and dates on each training; no calendar view |
| 37 | Internal and external training records | 85% | Deep | Vendor, link, fees, cost total |
| 38 | Training attendance and participants | 75% | Medium | Status per person; no sign-in sheet |
| 39 | Trainer details and feedback | 70% | Medium | Trainer field; employee feedback 1 to 5 |
| 40 | Employee-wise training updates (date, duration, certificate) | 80% | Deep | My Trainings, certificates |
| 41 | Training history in employee profile | 85% | Deep | Inside the employee profile for HR and senior management; employees see their own in My Trainings |
| 42 | Assessment and effectiveness reports | 65% | Medium | Training effectiveness report per training and per department: completion, no-show, score, feedback, review gap, cost per head, CSV |
| 43 | Reminders for upcoming and pending training | 85% | Deep | Runs every morning by itself (and from the button): starts within 7 days, still pending after the end date, feedback missing; never twice a day |
| 44 | Individual Training Needs Analysis | 55% | Medium | Skill ratings per person |
| 45 | Training gap analysis | 65% | Medium | Gap list with suggested trainings and one-click assign |
| 46 | Individual training plan (topics, timelines, priorities) | 35% | Surface | Assigned trainings with dates; no priority or plan document |
| 47 | Training follow-up | 70% | Medium | Status per assignment; HR is reminded automatically when results are missing a week after the end and when the effectiveness review is due after a month |
| 48 | Training effectiveness review | 25% | Surface | Note field only |
| 49 | Performance review and appraisal records | 80% | Deep | Yearly cycle, staged ratings, final decision |
| 50 | Work quality, productivity, target records | 30% | Surface | Captured in ratings and comments; no target tracking |
| 51 | Behaviour, discipline, teamwork feedback | 35% | Surface | Comments only; no structured form |
| 52 | Attendance, punctuality, leave records | 70% | Medium | Yearly summary shown to the director |
| 53 | Strengths and areas for improvement | 80% | Deep | Entered by the head |
| 54 | HOD / manager feedback and ratings | 85% | Deep | 1 to 5 plus comment |
| 55 | Improvement plans and follow-up | 55% | Medium | Plan recorded; no follow-up tracking |
| 56 | Annual review history | 75% | Medium | History API and view for authorised people; no dedicated history screen |
| 57 | Resignation and termination management | 70% | Medium | Existing exit module |
| 58 | Termination and relieving letters | 85% | Deep | Relieving and termination letters from one form, with ECP numbers kept in the letter register (same person keeps the same number) |
| 59 | Exit interview and feedback | 80% | Deep | Existing |
| 60 | Handover and clearance checklist | 80% | Deep | Existing |
| 61 | Full and final settlement tracking | 75% | Medium | Existing |
| 62 | Exit records and document storage | 70% | Medium | Existing |

Counting each item at its percentage, the module list is about **75% complete** overall (up from 70% after the gap-closing round on 25/11/2026). Deep: 34 items. Medium: 22. Surface: 6. Not built: 0.

Gaps closed on 25/11/2026: reports (7, 33, 42), salary history (21), training in the employee profile (41), automatic reminders and follow-ups (43, 47), apprentice type (26), relieving and termination letter numbering (58), candidate-side offer decline (18), JD file on requisitions (3).

Still surface level: document verification dashboard (24), automatic employee record (25), individual training plan with priorities (46), training effectiveness note only (48), work quality and target records (50), behaviour feedback form (51).
