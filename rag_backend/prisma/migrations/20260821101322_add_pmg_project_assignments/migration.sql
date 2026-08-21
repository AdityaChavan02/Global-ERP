-- CreateTable
CREATE TABLE "pmg_project_assignments" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "role" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pmg_project_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pmg_project_assignments_project_id_idx" ON "pmg_project_assignments"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "pmg_project_assignments_employee_id_project_id_key" ON "pmg_project_assignments"("employee_id", "project_id");

-- AddForeignKey
ALTER TABLE "pmg_project_assignments" ADD CONSTRAINT "pmg_project_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

