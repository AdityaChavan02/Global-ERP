# F40 — Skills, training and qualification

Key: `erp.people.skills` · P2 · Depends on: F13, F33, HRMS employee
Provenance: first-principles (ISO 9001 §7.2 competence); Carbon docs (behaviour: required courses, assignment to groups, periodic frequency, completion tracking, reminders; qualification used as a work-centre requirement). People identity comes from HRMS; no duplicate employee table.

## 1. Purpose and 5 whys
Only qualified people do skilled/safety work, and we can prove it. Why connect to work centres? A welder without current qualification must not start the weld. Why expiry? Qualifications lapse. Why HRMS identity? One person, one record.

## 2. Model
- `erp_skill` (org, name, category, requires_expiry, default_validity_months, levels jsonb [1..4 labels])
- `erp_person_skill` (employee_ref, skill_id, level, certified_on, expires_on, evidence_file_id, assessed_by)
- `erp_training_course` (org, name, kind mandatory|optional, frequency once|annual|every_n_months, content_kind text|pdf|video_link|external, quiz jsonb, passing_pct, skill_ids granted, active)
- `erp_training_assignment` (course_id, employee_ref or group, due_date, status pending|in_progress|passed|failed|overdue|waived, completed_at, score, period_label, assigned_by)
- `erp_training_group` links to HRMS departments/designations.
- Requirements: `erp_work_centre_skill` (F13), `erp_wo_op_skill` (F12) and procedure steps (F35).

## 3. Rules
- V1 qualification check: person ok if skill level ≥ required and not expired, on the **date of the action**.
- V2 expired/missing → warn or block per requirement; override logged and notified to supervisor.
- V3 mandatory training reminders weekly while pending; overdue escalates to manager (HRMS reporting line).
- V4 completing a course with `skill_ids` auto-grants/renews those skills with new expiry.
- V5 scheduling (F32) considers only qualified, present people (leave/shift from HRMS if linked).
- V6 external training = name-only assignment marked complete by admin with certificate file.
- V7 skill matrix report: people × skills with expiries; coverage risk (skills with <2 qualified people on a shift).
- V8 personal data limited to what qualification needs; visible to person, manager, QA, HR.

## 4. UI
Skill matrix grid; "my training" page; floor app shows the lock icon with reason on gated ops.

## 5. Tests
Date-of-action validity; renewal on course pass; scheduling exclusion; coverage-risk query.
