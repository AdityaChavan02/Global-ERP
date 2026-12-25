-- DSI (Daily Small Improvements): a before and after picture, what was wrong and what is better. Additive and safe to run twice.
CREATE TABLE IF NOT EXISTS hr_dsi_posts (
    id           text PRIMARY KEY,
    employee_id  text NOT NULL,
    title        text NOT NULL,
    problem      text NOT NULL,
    improvement  text NOT NULL,
    before_image text NOT NULL,
    after_image  text NOT NULL,
    created_at   timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_dsi_posts_created_idx ON hr_dsi_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS hr_dsi_posts_emp_idx ON hr_dsi_posts (employee_id, created_at DESC);
ALTER TABLE hr_dsi_posts ENABLE ROW LEVEL SECURITY;
