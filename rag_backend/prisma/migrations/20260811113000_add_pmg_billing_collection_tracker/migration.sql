-- PMG billing and collection tracker. Amounts are stored in INR and converted to crores by the dashboard.
CREATE TABLE "pmg_billing_collection_entries" (
    "id" TEXT NOT NULL,
    "sr_no" INTEGER NOT NULL DEFAULT 1,
    "project_id" TEXT,
    "project_name" TEXT NOT NULL,
    "location" TEXT,
    "portfolio" TEXT NOT NULL DEFAULT 'Design',
    "opening_order" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "current_open_order" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balance_as_of" TEXT,
    "status" TEXT NOT NULL DEFAULT 'On Track',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pmg_billing_collection_entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pmg_billing_collection_months" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "is_actual" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pmg_billing_collection_months_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pmg_billing_collection_months_entry_id_metric_month_key"
ON "pmg_billing_collection_months"("entry_id", "metric", "month");

ALTER TABLE "pmg_billing_collection_months"
ADD CONSTRAINT "pmg_billing_collection_months_entry_id_fkey"
FOREIGN KEY ("entry_id") REFERENCES "pmg_billing_collection_entries"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
