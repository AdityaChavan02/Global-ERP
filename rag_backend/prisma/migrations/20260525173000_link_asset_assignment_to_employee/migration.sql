-- Clean up existing orphan asset assignments before adding the foreign key
DELETE FROM "AssetAssignment" aa
WHERE NOT EXISTS (
  SELECT 1
  FROM "Employee" e
  WHERE e."EMPNO" = aa."employeeId"
);

-- Enforce the relationship to the employee master table
ALTER TABLE "AssetAssignment"
ADD CONSTRAINT "AssetAssignment_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "Employee"("EMPNO")
ON DELETE CASCADE ON UPDATE CASCADE;
