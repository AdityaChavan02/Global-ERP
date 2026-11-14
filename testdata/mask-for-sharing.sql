-- Masks personal identifiers in a scratch copy of the database so it can be shared for testing.
-- Names, salaries, punches, attendance, payslips, leave and policy data are kept.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tables that are not needed for HR testing, hold third-party personal data, secrets or very large logs.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND (
      tablename LIKE 'rag\_%' OR tablename IN (
      'audit_logs','RefreshToken','account_access_events','agreements','hr_employee_documents','hr_documents',
      'EPFSubmission','ESISubmission','NominationSubmission','OfferLetter','ChatSession','ChatMessage','Personalization',
      'export_vendors','export_vendor_submissions','export_vendor_submission_revisions','approved_inquiry_archives',
      'inquiry_submissions','inquiry_vendor_assignments','vendor_escalation_contacts','vendor_registration_requests',
      'vendors','VendorAssetRecord','platform_users','interview_rounds','recruitment_form_submissions','hr_notifications'))
  LOOP
    EXECUTE format('TRUNCATE TABLE %I CASCADE', r.tablename);
  END LOOP;
END $$;

-- Employees: synthetic identifiers.
WITH n AS (SELECT "EMPNO", row_number() OVER (ORDER BY "EMPNO") AS rn FROM "Employee")
UPDATE "Employee" e SET
  "aadhaar" = lpad(n.rn::text, 12, '0'),
  "panNo" = 'TEST' || lpad(n.rn::text, 5, '0') || 'X',
  "bankName" = 'Test Bank',
  "bankAccountNumber" = '1000' || lpad(n.rn::text, 8, '0'),
  "bankIfscCode" = 'TEST0000001',
  "uanNumber" = NULL, "passportNo" = NULL, "passportExpiry" = NULL, "passportIssueDate" = NULL, "passportIssuedAt" = NULL,
  "licenseNo" = NULL, "licenseExpiry" = NULL, "licenseIssueDate" = NULL, "licenseIssuedAt" = NULL,
  "presentMobile" = '90000' || lpad(n.rn::text, 5, '0'), "permanentMobile" = '90000' || lpad(n.rn::text, 5, '0'),
  "emergencyMobile" = '91000' || lpad(n.rn::text, 5, '0'), "emergencyContactPerson" = 'Test Contact', "emergencyAddress" = 'Test address',
  "presentTelephone" = NULL, "permanentTelephone" = NULL,
  "presentEmail" = lower(e."EMPNO") || '@example.test', "permanentEmail" = lower(e."EMPNO") || '@example.test',
  "presentAddress" = 'Test address, Pune', "permanentAddress" = 'Test address, Pune',
  "dateOfBirth" = '1990-01-01', "photoDataUrl" = NULL
FROM n WHERE n."EMPNO" = e."EMPNO";

-- Logins: every account gets the test password 123456 and no forced change, so the laptop can sign in.
UPDATE "User" SET password_hash = crypt('123456', gen_salt('bf', 10)), must_change_password = false;

-- Remaining contact details.
UPDATE hr_contractors SET phone = NULL, email = NULL, address = NULL, gstin = NULL, contact_person = NULL;
UPDATE recruitment_candidates SET phone = NULL, email = id || '@example.test', "cvUrl" = NULL, "cvFileName" = NULL;
UPDATE "OnboardingSubmission" SET email = id || '@example.test', "formData" = '{}'::jsonb;
UPDATE hr_policy_acknowledgments SET ip_address = NULL, signature_name = NULL;
UPDATE exit_cases SET interview_token = NULL, interview_token_expires_at = NULL;
UPDATE organizations SET address = NULL;
