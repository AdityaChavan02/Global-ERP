-- CreateTable
CREATE TABLE "ItAsset" (
    "id" SERIAL NOT NULL,
    "employee_id" TEXT NOT NULL,
    "employee_name" TEXT NOT NULL,
    "asset_name" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "date_assigned" TIMESTAMP(3) NOT NULL,
    "date_expires" TIMESTAMP(3),
    "description" TEXT,
    "created_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ItAsset_asset_id_key" ON "ItAsset"("asset_id");

-- CreateIndex
CREATE INDEX "ItAsset_employee_id_idx" ON "ItAsset"("employee_id");

-- CreateIndex
CREATE INDEX "ItAsset_employee_name_idx" ON "ItAsset"("employee_name");

-- AddForeignKey
ALTER TABLE "ItAsset" ADD CONSTRAINT "ItAsset_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
