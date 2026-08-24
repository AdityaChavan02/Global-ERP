-- CreateEnum
CREATE TYPE "GrievanceStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "hr_grievances" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "GrievanceStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "sla_deadline" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "hr_grievances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_grievances_employee_id_idx" ON "hr_grievances"("employee_id");

-- CreateIndex
CREATE INDEX "hr_grievances_status_idx" ON "hr_grievances"("status");

-- AddForeignKey
ALTER TABLE "hr_grievances" ADD CONSTRAINT "hr_grievances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

