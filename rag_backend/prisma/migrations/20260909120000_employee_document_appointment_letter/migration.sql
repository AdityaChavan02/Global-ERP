-- Employee Master document overhaul: a distinct document type for the
-- appointment / contract letter, alongside the existing OFFER_LETTER.
-- Additive enum value only - no data change, safe to apply on a live DB
-- (PostgreSQL 12+ allows ADD VALUE outside an explicit usage in the same txn).
--
--   psql "$PROD_DIRECT_URL" -v ON_ERROR_STOP=1 -f migration.sql

ALTER TYPE "EmployeeDocumentType" ADD VALUE IF NOT EXISTS 'APPOINTMENT_LETTER';
