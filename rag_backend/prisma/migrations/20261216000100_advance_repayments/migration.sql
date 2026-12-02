-- Money paid back against salary advances, apart from what payslips already recover. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_advance_repayments (
    id          text PRIMARY KEY,
    employee_id text NOT NULL,
    paid_on     date NOT NULL,
    amount      double precision NOT NULL CHECK (amount > 0),
    note        text,
    recorded_by text,
    created_at  timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_advance_repayments_emp_idx ON hr_advance_repayments (employee_id);
ALTER TABLE hr_advance_repayments ENABLE ROW LEVEL SECURITY;
