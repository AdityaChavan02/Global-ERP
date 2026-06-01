/*
  Warnings:

  - You are about to drop the column `assets` on the `AssetAssignment` table. All the data in the column will be lost.
  - You are about to drop the column `assets` on the `VendorAssetRecord` table. All the data in the column will be lost.
  - You are about to drop the `AssetDetail` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExportInquirySubmission` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `VendorAssetDetail` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[employeeId]` on the table `AssetAssignment` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "AssetDetail" DROP CONSTRAINT "AssetDetail_assignmentId_fkey";

-- DropForeignKey
ALTER TABLE "VendorAssetDetail" DROP CONSTRAINT "VendorAssetDetail_vendorRecordId_fkey";

-- AlterTable
ALTER TABLE "AssetAssignment" DROP COLUMN "assets";

-- AlterTable
ALTER TABLE "VendorAssetRecord" DROP COLUMN "assets";

-- DropTable
DROP TABLE "AssetDetail";

-- DropTable
DROP TABLE "ExportInquirySubmission";

-- DropTable
DROP TABLE "VendorAssetDetail";

-- CreateTable
CREATE TABLE "export_inquiries" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "companyName" TEXT,
    "contactPerson" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "department" TEXT NOT NULL DEFAULT 'Export',
    "formData" JSONB NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ITAssetDetail" (
    "id" TEXT NOT NULL,
    "assetAssignmentId" TEXT NOT NULL,
    "assetName" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "serialNumber" TEXT,
    "assetId" TEXT NOT NULL,
    "dateAssigned" TEXT,
    "dateExpires" TEXT,
    "warrantyDate" TEXT,
    "description" TEXT,
    "software" JSONB,

    CONSTRAINT "ITAssetDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneralAssetDetail" (
    "id" TEXT NOT NULL,
    "vendorAssetRecordId" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "assetName" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "serialNumber" TEXT,
    "assetId" TEXT NOT NULL,
    "dateAssigned" TEXT,
    "dateExpires" TEXT,
    "warrantyDate" TEXT,
    "maintenanceDate" TEXT,
    "description" TEXT,

    CONSTRAINT "GeneralAssetDetail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_vendors" (
    "id" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "companyName" TEXT,
    "contactPerson" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    "sourceInquiryId" TEXT,
    "registrationData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "export_inquiries_inquiryId_key" ON "export_inquiries"("inquiryId");

-- CreateIndex
CREATE UNIQUE INDEX "export_vendors_email_key" ON "export_vendors"("email");

-- CreateIndex
CREATE UNIQUE INDEX "AssetAssignment_employeeId_key" ON "AssetAssignment"("employeeId");

-- AddForeignKey
ALTER TABLE "ITAssetDetail" ADD CONSTRAINT "ITAssetDetail_assetAssignmentId_fkey" FOREIGN KEY ("assetAssignmentId") REFERENCES "AssetAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneralAssetDetail" ADD CONSTRAINT "GeneralAssetDetail_vendorAssetRecordId_fkey" FOREIGN KEY ("vendorAssetRecordId") REFERENCES "VendorAssetRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
