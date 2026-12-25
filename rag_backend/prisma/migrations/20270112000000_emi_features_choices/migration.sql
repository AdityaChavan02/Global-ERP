-- Bank EMIs the company pays from salary, what employees choose to repay advances with, days adjusted against an advance,
-- and which people have already seen a "what's new" notice. Additive and safe to run twice.
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS emi double precision DEFAULT 0;

CREATE TABLE IF NOT EXISTS hr_emi_plans (
    id             text PRIMARY KEY,
    employee_id    text NOT NULL,
    lender         text NOT NULL,
    loan_ref       text,
    monthly_amount double precision NOT NULL CHECK (monthly_amount > 0),
    start_month    text NOT NULL CHECK (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    installments   integer CHECK (installments IS NULL OR installments > 0),
    active         boolean NOT NULL DEFAULT true,
    note           text,
    created_by     text,
    created_at     timestamp(3) NOT NULL DEFAULT now(),
    updated_at     timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_emi_plans_emp_idx ON hr_emi_plans (employee_id);
ALTER TABLE hr_emi_plans ENABLE ROW LEVEL SECURITY;

-- SALARY: the amount the person wants taken from this month's pay (applies at once, never above what is owed).
-- LEAVE / ARREAR: days of earned leave or arrears they want set against the advance; HR confirms before anything moves.
CREATE TABLE IF NOT EXISTS hr_advance_choices (
    id          text PRIMARY KEY,
    employee_id text NOT NULL,
    month       text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    kind        text NOT NULL CHECK (kind IN ('SALARY', 'LEAVE', 'ARREAR')),
    amount      double precision NOT NULL CHECK (amount > 0), -- rupees for SALARY, days for LEAVE and ARREAR
    day_rate    double precision NOT NULL DEFAULT 0,          -- rupees per day when the days were chosen
    status      text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPLIED', 'REJECTED', 'CANCELLED')),
    decided_by  text,
    decided_at  timestamp(3),
    note        text,
    created_at  timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_advance_choices_emp_idx ON hr_advance_choices (employee_id, month);
-- One live choice of each kind per person per month.
CREATE UNIQUE INDEX IF NOT EXISTS hr_advance_choices_live_idx ON hr_advance_choices (employee_id, month, kind) WHERE status IN ('PENDING', 'APPLIED');
ALTER TABLE hr_advance_choices ENABLE ROW LEVEL SECURITY;

-- Earned-leave days or arrear days used up against an advance. The leave and arrears ledgers read these.
CREATE TABLE IF NOT EXISTS hr_balance_debits (
    id          text PRIMARY KEY,
    employee_id text NOT NULL,
    kind        text NOT NULL CHECK (kind IN ('LEAVE', 'ARREAR')),
    month       text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    days        double precision NOT NULL CHECK (days > 0),
    reason      text,
    choice_id   text,
    created_at  timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_balance_debits_emp_idx ON hr_balance_debits (employee_id, kind);
ALTER TABLE hr_balance_debits ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS hr_feature_seen (
    employee_id text NOT NULL,
    feature_key text NOT NULL,
    seen_at     timestamp(3) NOT NULL DEFAULT now(),
    PRIMARY KEY (employee_id, feature_key)
);
ALTER TABLE hr_feature_seen ENABLE ROW LEVEL SECURITY;
