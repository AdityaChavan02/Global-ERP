-- Extra access given to one person ends after 90 days. Access already given gets 90 days from now.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS grants_expire_at TIMESTAMP(3);
UPDATE "User" SET grants_expire_at = now() + interval '90 days'
 WHERE grants_expire_at IS NULL AND area_access IS NOT NULL AND area_access::text NOT IN ('{}', 'null');
