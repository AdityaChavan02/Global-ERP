# HR Management Module: requirements status

Source: "HR Management Module Details" (24/11/2026), 62 items. Status as of this build.
Depth: **Deep** = full flow with approvals, records, documents and access rules, tested. **Medium** = works end to end but with gaps. **Surface** = a first version only. **Not built**.

| # | Requirement | Done | Depth | What is there / what is missing |
|---|---|---|---|---|
| 1 | Department-wise requisition by HOD | 90% | Deep | Head raises for own department; HR can raise on behalf |
| 2 | Requirement details (designation, dept, vacancies, reason) | 90% | Deep | All fields, reason list |
| 3 | JD and qualification / experience | 80% | Medium | Text fields; no JD file upload on the requisition |
| 4 | Joining date and salary range | 90% | Deep | Needed-by date, salary range |
| 5 | Approval HOD / HR / Director | 85% | Deep | HOD raises, HR approves, director view-only (as decided) |
| 6 | Requisition status tracking | 85% | Deep | Waiting for HR, in recruitment, rejected, closed |
| 7 | Manpower and vacancy reports | 25% | Surface | Counts by status only; no vacancy report or export |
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
| 18 | Offer acceptance, joining confirmation | 75% | Medium | Existing acceptance and onboarding; HR records withdrawals with reasons; no candidate-side decline page |
| 19 | Salary revision / increment letter | 85% | Deep | HR quotes, director approves, finance fixes, letter PDF |
| 20 | Promotion letter | 85% | Deep | New designation applied on finance confirmation |
| 21 | Salary revision history | 60% | Medium | Stored and served to finance and director; no history screen yet |
| 22 | Approval workflow for revisions and promotions | 90% | Deep | HR, director, finance; role checks tested |
| 23 | Candidate document upload | 75% | Medium | Existing candidate portal |
| 24 | Document verification and pending tracking | 50% | Surface | Existing onboarding review; no pending-documents dashboard |
| 25 | Auto employee record after selection | 55% | Surface | Existing agreement flow creates the record; some manual steps remain |
| 26 | Separate records: employees, interns, apprentices | 45% | Surface | Hiring type (intern, junior, manager) is recorded; apprentice is not a separate type yet |
| 27 | Employee document storage and download | 80% | Deep | Existing Document Center |
| 28 | Employee ID card with photo | 85% | Deep | Front and back, ECP logo, numbered, issue log |
| 29 | Employee details, dept, designation, manager | 90% | Deep | Existing Employee Master (CTC column removed) |
| 30 | Uniform and safety shoe records | 85% | Deep | Size, issue, replacement due, reminders, manual daily compliance log |
| 31 | Birthday and work anniversary reminders | 70% | Medium | Existing notifications |
| 32 | Email notifications (interview, selection, offer, joining) | 70% | Medium | Role details, application form, appointment letter, payslips by email; interview-scheduled mail not reviewed |
| 33 | Employee dashboard and reports | 55% | Surface | Existing dashboards; no consolidated HR reports for the new modules |
| 34 | Secure access to records | 85% | Deep | Role checks on every new route, restricted salary views, security headers and rate limits |
| 35 | Induction programme and checklist | 80% | Deep | Editable checklist, owners, due dates, overdue flags, new-joiner prompt |
| 36 | Training calendar and annual plan | 65% | Medium | Plan year and dates on each training; no calendar view |
| 37 | Internal and external training records | 85% | Deep | Vendor, link, fees, cost total |
| 38 | Training attendance and participants | 75% | Medium | Status per person; no sign-in sheet |
| 39 | Trainer details and feedback | 70% | Medium | Trainer field; employee feedback 1 to 5 |
| 40 | Employee-wise training updates (date, duration, certificate) | 80% | Deep | My Trainings, certificates |
| 41 | Training history in employee profile | 40% | Surface | Employee sees own; not yet inside the HR profile screen |
| 42 | Assessment and effectiveness reports | 25% | Surface | Score and note only; no report |
| 43 | Reminders for upcoming and pending training | 55% | Medium | Assignment notice plus a manual "send reminders" button; no automatic schedule |
| 44 | Individual Training Needs Analysis | 55% | Medium | Skill ratings per person |
| 45 | Training gap analysis | 65% | Medium | Gap list with suggested trainings and one-click assign |
| 46 | Individual training plan (topics, timelines, priorities) | 35% | Surface | Assigned trainings with dates; no priority or plan document |
| 47 | Training follow-up | 50% | Medium | Status per assignment; no follow-up reminders |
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
| 58 | Termination and relieving letters | 50% | Surface | Existing relieving form; numbering not applied yet |
| 59 | Exit interview and feedback | 80% | Deep | Existing |
| 60 | Handover and clearance checklist | 80% | Deep | Existing |
| 61 | Full and final settlement tracking | 75% | Medium | Existing |
| 62 | Exit records and document storage | 70% | Medium | Existing |

Counting each item at its percentage, the module list is about **70% complete** overall. Deep: 28 items. Medium: 22. Surface: 12. Not built: 0.

Known gaps to close next: reports (7, 33, 42), salary history screen (21), training in the employee profile (41), automatic reminders (43, 47), apprentice record type (26), relieving and termination letter numbering (58), candidate-side offer decline page (18), JD file on requisitions (3).
