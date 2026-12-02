-- A manager's claim is held by senior management as a group (their logins have no employee record): no single approver. Safe to run twice.
ALTER TABLE hr_reimbursements ALTER COLUMN approver_empno DROP NOT NULL;
