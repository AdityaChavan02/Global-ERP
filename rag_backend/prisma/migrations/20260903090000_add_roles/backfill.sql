-- OPTIONAL, cosmetic. Apply by hand if you want existing EMPLOYEE users
-- relabelled to JUNIOR. Not required: EMPLOYEE == JUNIOR in RLS and rbac.
--   psql "$DIRECT_URL" -c "UPDATE \"User\" SET role = 'JUNIOR' WHERE role = 'EMPLOYEE';"
UPDATE "User" SET role = 'JUNIOR' WHERE role = 'EMPLOYEE';
