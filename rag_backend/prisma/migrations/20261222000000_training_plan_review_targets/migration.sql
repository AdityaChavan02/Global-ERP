-- Individual training plan (priority, target date) and a structured effectiveness review.
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'MEDIUM';
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS due_date TEXT;
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS topics TEXT;
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS applied_rating INTEGER;
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS effectiveness_by TEXT;
ALTER TABLE hr_training_assignments ADD COLUMN IF NOT EXISTS effectiveness_at TIMESTAMP(3);
-- Monthly review: discipline and behaviour ratings, and the target that was set. All written by a person.
ALTER TABLE hr_performance_reviews ADD COLUMN IF NOT EXISTS discipline INTEGER;
ALTER TABLE hr_performance_reviews ADD COLUMN IF NOT EXISTS behaviour INTEGER;
ALTER TABLE hr_performance_reviews ADD COLUMN IF NOT EXISTS target TEXT;
ALTER TABLE hr_performance_reviews ADD COLUMN IF NOT EXISTS target_result TEXT;
ALTER TABLE hr_performance_reviews ADD COLUMN IF NOT EXISTS achieved TEXT;
