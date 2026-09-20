/*
  Warnings:

  - The `status` column on the `vendor_registration_requests` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "VendorRegistrationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'PENDING', 'IN_REVIEW', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED', 'BLACKLISTED', 'EXPIRED');

-- AlterTable
ALTER TABLE "vendor_escalation_contacts" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "vendor_registration_data" ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "vendor_registration_requests" ADD COLUMN     "blacklist_reason" TEXT,
ADD COLUMN     "blacklisted_at" TIMESTAMP(3),
ADD COLUMN     "blacklisted_by" TEXT,
ADD COLUMN     "rejected_at" TIMESTAMP(3),
ADD COLUMN     "rejected_by" TEXT,
DROP COLUMN "status",
ADD COLUMN     "status" "VendorRegistrationStatus" NOT NULL DEFAULT 'DRAFT';
