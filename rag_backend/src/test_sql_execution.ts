import "dotenv/config";
import prisma from "./prisma/client";

async function run() {
  const sql = `WITH emp AS (
  SELECT *
  FROM "Employee"
  WHERE "name" ILIKE '%karan%'
)
SELECT
  e."EMPNO",
  e."candidateId",
  e."name",
  e."nationality",
  e."reportingManager",
  e."department",
  e."dateOfBirth",
  e."grade",
  e."designation",
  e."maritalStatus",
  e."bloodGroup",
  e."panNo",
  e."aadhaar",
  e."presentAddress",
  e."presentMobile",
  e."presentEmail",
  e."permanentAddress",
  e."permanentMobile",
  e."permanentEmail",
  e."emergencyContactPerson",
  e."emergencyMobile",
  e."emergencyAddress",
  e."family",
  e."education",
  e."training",
  e."employment",
  e."languages",
  e."references",
  e."computerProficiency",
  e."specialTraining",
  e."passportNo",
  e."licenseNo",
  e."hobbies",
  e."photoDataUrl",
  e."created_at",
  e."updated_at",
  COALESCE(json_agg(DISTINCT jsonb_build_object(
    'assetAssignmentId', aa."id",
    'status', aa."status",
    'assignedAt', aa."assignedAt",
    'assets', COALESCE(
      json_agg(
        DISTINCT jsonb_build_object(
          'assetId', iad."assetId",
          'assetName', iad."assetName",
          'modelName', iad."modelName",
          'serialNumber', iad."serialNumber",
          'dateAssigned', iad."dateAssigned",
          'dateExpires', iad."dateExpires",
          'warrantyDate', iad."warrantyDate",
          'description', iad."description"
        )
      ) FILTER (WHERE iad."id" IS NOT NULL),
      '[]'::json
    )
  ) FILTER (WHERE aa."id" IS NOT NULL), '[]'::json) AS asset_assignments,
  COALESCE(json_agg(DISTINCT jsonb_build_object(
    'id', epf."id",
    'status', epf."status",
    'submittedAt', epf."submittedAt",
    'formData', epf."formData"
  ) FILTER (WHERE epf."id" IS NOT NULL), '[]'::json) AS epf_submissions,
  COALESCE(json_agg(DISTINCT jsonb_build_object(
    'id', esi."id",
    'status', esi."status",
    'submittedAt', esi."submittedAt",
    'formData', esi."formData"
  ) FILTER (WHERE esi."id" IS NOT NULL), '[]'::json) AS esi_submissions,
  COALESCE(json_agg(DISTINCT jsonb_build_object(
    'id', nom."id",
    'status', nom."status",
    'submittedAt', nom."submittedAt",
    'formData', nom."formData"
  ) FILTER (WHERE nom."id" IS NOT NULL), '[]'::json) AS nomination_submissions
FROM emp e
LEFT JOIN "AssetAssignment" aa ON aa."employeeId" = e."EMPNO"
LEFT JOIN "ITAssetDetail" iad ON iad."assetAssignmentId" = aa."id"
LEFT JOIN "EPFSubmission" epf ON epf."candidateId" = e."candidateId"
LEFT JOIN "ESISubmission" esi ON esi."candidateId" = e."candidateId"
LEFT JOIN "NominationSubmission" nom ON nom."candidateId" = e."candidateId"
GROUP BY e."EMPNO";`;

  try {
    const rows = await prisma.$queryRawUnsafe(sql);
    console.log("Returned rows:", rows);
  } catch (error) {
    console.error("SQL Error:", error);
  }
}

run().catch(console.error);
