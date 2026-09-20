-- Create vendor sequence table for sequential vendor IDs
CREATE TABLE IF NOT EXISTS "vendor_sequence" (
    "id" TEXT NOT NULL,
    "last_num" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_sequence_pkey" PRIMARY KEY ("id")
);

-- Initialize the sequence with the current max vendor count
INSERT INTO "vendor_sequence" ("id", "last_num", "updated_at")
VALUES ('vendor-seq', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- First, change the vendor_id column type from UUID to TEXT
ALTER TABLE "vendors" ALTER COLUMN "vendor_id" TYPE TEXT;

-- Update existing vendors to have sequential IDs
DO $$
DECLARE
    v_record RECORD;
    v_counter INTEGER := 0;
BEGIN
    -- Convert all existing vendors to sequential format
    FOR v_record IN 
        SELECT vendor_id 
        FROM vendors 
        WHERE vendor_id !~ '^V-[0-9]+$'
        ORDER BY created_at
    LOOP
        v_counter := v_counter + 1;
        
        -- Update the vendor with new sequential ID
        UPDATE vendors 
        SET vendor_id = 'V-' || v_counter 
        WHERE vendor_id = v_record.vendor_id;
    END LOOP;
    
    -- If there are already V-X format vendors, get the max
    SELECT COALESCE(MAX(CAST(SUBSTRING(vendor_id FROM 3) AS INTEGER)), v_counter)
    INTO v_counter
    FROM vendors
    WHERE vendor_id ~ '^V-[0-9]+$';
    
    -- Update the final sequence number
    UPDATE vendor_sequence SET last_num = v_counter WHERE id = 'vendor-seq';
END $$;

