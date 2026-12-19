-- When a role's last vacancy was filled, so time to fill can be shown per role.
ALTER TABLE recruitment_roles ADD COLUMN IF NOT EXISTS filled_at TIMESTAMP(3);
-- Roles already marked Filled: the day they were last changed is the best record there is.
UPDATE recruitment_roles SET filled_at = updated_at WHERE status = 'Filled' AND filled_at IS NULL;
