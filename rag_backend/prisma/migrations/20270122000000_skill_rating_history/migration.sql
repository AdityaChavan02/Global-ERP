CREATE TABLE IF NOT EXISTS "hr_skill_ratings" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,
    "required_level" INTEGER NOT NULL,
    "current_level" INTEGER NOT NULL,
    "rated_by" TEXT,
    "rated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organization_id" TEXT NOT NULL DEFAULT 'default-org',
    CONSTRAINT "hr_skill_ratings_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_skill_ratings_employee_id_skill_id_idx" ON "hr_skill_ratings"("employee_id", "skill_id");
-- Ratings already on record become the first line of each history.
INSERT INTO "hr_skill_ratings" ("id", "employee_id", "skill_id", "required_level", "current_level", "rated_by", "rated_at", "organization_id")
SELECT gen_random_uuid()::text, s."employee_id", s."skill_id", s."required_level", s."current_level", s."rated_by", s."updated_at", s."organization_id"
FROM "hr_employee_skills" s WHERE NOT EXISTS (SELECT 1 FROM "hr_skill_ratings");
ALTER TABLE "hr_skill_ratings" ENABLE ROW LEVEL SECURITY;
