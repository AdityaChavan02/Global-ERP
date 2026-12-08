-- Finance checks each payslip before the month's payslips can be emailed. A review counts only while the payslip still
-- shows the figures that were checked. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_payslip_reviews (
  id          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  pay_month   integer NOT NULL,
  pay_year    integer NOT NULL,
  emp_no      text NOT NULL,
  net_payable double precision NOT NULL,
  paid_days   double precision NOT NULL,
  reviewed_by text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pay_month, pay_year, emp_no)
);
ALTER TABLE hr_payslip_reviews ENABLE ROW LEVEL SECURITY;
