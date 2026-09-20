-- Enable RLS on core tables
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Employee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pmg_projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pmg_scrum_tasks" ENABLE ROW LEVEL SECURITY;

-- 1. User Table Policies
-- Users can read their own data
CREATE POLICY "Users can read own data" ON "User"
  FOR SELECT
  USING (
    email = current_setting('request.jwt.claims', true)::json->>'email'
  );

-- Admins and HR can read all users
CREATE POLICY "Admin and HR can read all users" ON "User"
  FOR SELECT
  USING (
    (current_setting('request.jwt.claims', true)::json->>'role') IN ('ADMIN', 'HR')
  );

-- 2. Employee Table Policies
-- Employees can view their own profile
CREATE POLICY "Employees can read own profile" ON "Employee"
  FOR SELECT
  USING (
    "EMPNO" = current_setting('request.jwt.claims', true)::json->>'empno'
  );

-- Managers can view their direct reports
CREATE POLICY "Managers can read direct reports" ON "Employee"
  FOR SELECT
  USING (
    "reportingManagerId" = current_setting('request.jwt.claims', true)::json->>'empno'
  );

-- HOD can view department members
CREATE POLICY "HOD can read department members" ON "Employee"
  FOR SELECT
  USING (
    "department" = current_setting('request.jwt.claims', true)::json->>'department'
  );

-- Admin and HR can read all employees
CREATE POLICY "Admin and HR can read all employees" ON "Employee"
  FOR SELECT
  USING (
    (current_setting('request.jwt.claims', true)::json->>'role') IN ('ADMIN', 'HR')
  );

-- 3. PMG Projects Policies (Example for Department Isolation)
-- All authenticated users can view PMG projects
CREATE POLICY "All users can view PMG projects" ON "pmg_projects"
  FOR SELECT
  USING (
    current_setting('request.jwt.claims', true)::json->>'email' IS NOT NULL
  );
