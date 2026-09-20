-- CreateTable
CREATE TABLE "VendorAssetRecord" (
    "id" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "vendorPhone" TEXT,
    "vendorAddress" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorAssetRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorAssetDetail" (
    "id" TEXT NOT NULL,
    "vendorRecordId" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "assetName" TEXT NOT NULL,
    "modelName" TEXT,
    "assetId" TEXT NOT NULL,
    "dateAssigned" TIMESTAMP(3) NOT NULL,
    "dateExpires" TIMESTAMP(3),
    "maintenanceDate" TIMESTAMP(3),
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorAssetDetail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorAssetDetail_vendorRecordId_idx" ON "VendorAssetDetail"("vendorRecordId");

-- AddForeignKey
ALTER TABLE "VendorAssetDetail" ADD CONSTRAINT "VendorAssetDetail_vendorRecordId_fkey" FOREIGN KEY ("vendorRecordId") REFERENCES "VendorAssetRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
