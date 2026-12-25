-- DSI: which department (or common area, cultural, other) the improvement is for. Safe to run twice.
ALTER TABLE hr_dsi_posts ADD COLUMN IF NOT EXISTS category text;
