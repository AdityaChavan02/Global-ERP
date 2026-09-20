-- CreateTable
CREATE TABLE "Payslip" (
    "id" TEXT NOT NULL,
    "empNo" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "designation" TEXT,
    "department" TEXT,
    "payMonth" INTEGER NOT NULL,
    "payYear" INTEGER NOT NULL,
    "totalDays" INTEGER NOT NULL,
    "lopDays" INTEGER NOT NULL DEFAULT 0,
    "paidDays" INTEGER NOT NULL,
    "annualCtc" DOUBLE PRECISION NOT NULL,
    "basicSalary" DOUBLE PRECISION NOT NULL,
    "hra" DOUBLE PRECISION NOT NULL,
    "conveyance" DOUBLE PRECISION NOT NULL,
    "medicalAllowance" DOUBLE PRECISION NOT NULL,
    "flexiAllowance" DOUBLE PRECISION NOT NULL,
    "grossEarnings" DOUBLE PRECISION NOT NULL,
    "epf" DOUBLE PRECISION NOT NULL,
    "pt" DOUBLE PRECISION NOT NULL,
    "esi" DOUBLE PRECISION NOT NULL,
    "tds" DOUBLE PRECISION NOT NULL,
    "totalDeductions" DOUBLE PRECISION NOT NULL,
    "employerEpf" DOUBLE PRECISION NOT NULL,
    "employerEsi" DOUBLE PRECISION NOT NULL,
    "netPayable" DOUBLE PRECISION NOT NULL,
    "generatedBy" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Payslip_empNo_idx" ON "Payslip"("empNo");

-- CreateIndex
CREATE INDEX "Payslip_payMonth_payYear_idx" ON "Payslip"("payMonth", "payYear");

-- CreateIndex
CREATE UNIQUE INDEX "Payslip_empNo_payMonth_payYear_key" ON "Payslip"("empNo", "payMonth", "payYear");
