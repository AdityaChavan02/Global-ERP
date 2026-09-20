-- Exit process umbrella record. Additive, guarded, idempotent.
-- Apply RLS_apply.sql after this.

CREATE TABLE IF NOT EXISTS "exit_cases" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "designation" TEXT,
    "department" TEXT,
    "dateOfJoining" TEXT,
    "lastWorkingDay" TEXT,
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "checklist" JSONB,
    "handover" JSONB,
    "noDues" JSONB,
    "settlement" JSONB,
    "exitInterview" JSONB,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exit_cases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exit_cases_employeeId_key" ON "exit_cases"("employeeId");
