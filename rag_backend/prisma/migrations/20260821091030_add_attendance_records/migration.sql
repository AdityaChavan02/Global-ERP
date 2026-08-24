-- CreateEnum
CREATE TYPE "AttendancePenalty" AS ENUM ('NONE', 'HALF_DAY', 'FULL_DAY');

-- CreateTable
CREATE TABLE "hr_attendance_records" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "punch_in" TIMESTAMP(3),
    "punch_out" TIMESTAMP(3),
    "hours_worked" DOUBLE PRECISION,
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "is_short_hours" BOOLEAN NOT NULL DEFAULT false,
    "is_red_day" BOOLEAN NOT NULL DEFAULT false,
    "penalty" "AttendancePenalty" NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_attendance_records_employee_id_date_idx" ON "hr_attendance_records"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_attendance_records_employee_id_date_key" ON "hr_attendance_records"("employee_id", "date");

-- AddForeignKey
ALTER TABLE "hr_attendance_records" ADD CONSTRAINT "hr_attendance_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

