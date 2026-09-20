-- CreateEnum (idempotent: a stale local dev DB may already have a "Role"
-- type left over from an earlier, since-reverted HRMS attempt; on a clean
-- database, e.g. production, this simply creates it as normal.)
DO $$ BEGIN
    CREATE TYPE "Role" AS ENUM ('EMPLOYEE', 'HR', 'ADMIN');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'EXITED');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('PERMANENT', 'PROBATION', 'INTERN', 'CONTRACT');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- AlterTable (idempotent for the same reason as the enum above)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "role" "Role" NOT NULL DEFAULT 'EMPLOYEE';

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "dateOfJoining" TIMESTAMP(3),
ADD COLUMN     "employmentType" "EmploymentType" NOT NULL DEFAULT 'PERMANENT',
ADD COLUMN     "exitDate" TIMESTAMP(3),
ADD COLUMN     "gender" "Gender",
ADD COLUMN     "probationEndDate" TIMESTAMP(3),
ADD COLUMN     "reportingManagerId" TEXT,
ADD COLUMN     "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "hr_policy_config" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_policy_config_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "hr_notifications" (
    "id" TEXT NOT NULL,
    "recipient_employee_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "requires_action" BOOLEAN NOT NULL DEFAULT false,
    "dedupe_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMP(3),
    "action_taken_at" TIMESTAMP(3),

    CONSTRAINT "hr_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_notifications_recipient_employee_id_read_at_idx" ON "hr_notifications"("recipient_employee_id", "read_at");

-- CreateIndex
CREATE INDEX "hr_notifications_type_idx" ON "hr_notifications"("type");

-- CreateIndex
CREATE INDEX "hr_notifications_created_at_idx" ON "hr_notifications"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_notifications_recipient_employee_id_dedupe_key_key" ON "hr_notifications"("recipient_employee_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "Employee_reportingManagerId_idx" ON "Employee"("reportingManagerId");

-- CreateIndex
CREATE INDEX "Employee_status_idx" ON "Employee"("status");

-- CreateIndex
CREATE INDEX "Employee_department_idx" ON "Employee"("department");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_reportingManagerId_fkey" FOREIGN KEY ("reportingManagerId") REFERENCES "Employee"("EMPNO") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_notifications" ADD CONSTRAINT "hr_notifications_recipient_employee_id_fkey" FOREIGN KEY ("recipient_employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

