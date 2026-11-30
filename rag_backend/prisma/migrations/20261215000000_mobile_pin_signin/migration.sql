-- Sign-in with mobile number and PIN. The sign-in number is kept apart from the employee record, so that editing an
-- employee's details can never move someone's sign-in to another phone.
CREATE TABLE IF NOT EXISTS login_mobiles (
    user_id    integer PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE,
    mobile     text NOT NULL UNIQUE,
    updated_at timestamp(3) NOT NULL DEFAULT now()
);
ALTER TABLE login_mobiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_pins ADD COLUMN IF NOT EXISTS must_change boolean NOT NULL DEFAULT false;
ALTER TABLE user_pins ADD COLUMN IF NOT EXISTS locked_until timestamp(3);
