-- DSI: a second before picture and a second after picture, and a note of when a post was last edited. Safe to run twice.
ALTER TABLE hr_dsi_posts ADD COLUMN IF NOT EXISTS before_image2 text;
ALTER TABLE hr_dsi_posts ADD COLUMN IF NOT EXISTS after_image2 text;
ALTER TABLE hr_dsi_posts ADD COLUMN IF NOT EXISTS edited_at timestamp(3);
