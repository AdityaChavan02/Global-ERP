ALTER TABLE "Employee" ADD COLUMN "candidateId" TEXT;

CREATE UNIQUE INDEX "Employee_candidateId_key" ON "Employee"("candidateId");
