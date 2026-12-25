-- What actually went out each month against what the payslip said, with the reason for any difference,
-- and the questions people raise on their salary before it is final.
create table if not exists hr_salary_ledger (
    emp_no     text not null,
    pay_year   int not null,
    pay_month  int not null,
    paid       double precision,
    reason     text not null default '',
    updated_by text,
    updated_at timestamptz not null default now(),
    primary key (emp_no, pay_year, pay_month)
);
create table if not exists hr_salary_queries (
    id          text primary key,
    emp_no      text not null,
    pay_year    int not null,
    pay_month   int not null,
    message     text not null,
    status      text not null default 'OPEN',
    reply       text not null default '',
    created_at  timestamptz not null default now(),
    resolved_by text,
    resolved_at timestamptz
);
create index if not exists hr_salary_queries_month on hr_salary_queries (pay_year, pay_month, emp_no);
alter table hr_salary_ledger enable row level security;
alter table hr_salary_queries enable row level security;
