-- CreateTable
CREATE TABLE "hr_salary_structures" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "ctc_annual" DOUBLE PRECISION NOT NULL,
    "basic_annual" DOUBLE PRECISION NOT NULL,
    "hra_annual" DOUBLE PRECISION NOT NULL,
    "conveyance_annual" DOUBLE PRECISION NOT NULL,
    "medical_annual" DOUBLE PRECISION NOT NULL,
    "flexi_annual" DOUBLE PRECISION NOT NULL,
    "gross_annual" DOUBLE PRECISION NOT NULL,
    "pt_annual" DOUBLE PRECISION NOT NULL,
    "pf_employee_annual" DOUBLE PRECISION NOT NULL,
    "pf_employer_annual" DOUBLE PRECISION NOT NULL,
    "gratuity_annual" DOUBLE PRECISION NOT NULL,
    "esi_applicable" BOOLEAN NOT NULL DEFAULT false,
    "esi_employee_annual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "esi_employer_annual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net_annual" DOUBLE PRECISION NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "revision_reason" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_salary_structures_employee_id_effective_from_idx" ON "hr_salary_structures"("employee_id", "effective_from");

-- AddForeignKey
ALTER TABLE "hr_salary_structures" ADD CONSTRAINT "hr_salary_structures_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

