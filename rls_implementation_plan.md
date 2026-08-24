# Supabase Row Level Security (RLS) Implementation Plan

This document outlines the strategy for securing the Supabase database using PostgreSQL Row Level Security (RLS) policies.

## 1. Overview of Roles and Access Levels
The application currently uses the `Role` enum (`ADMIN`, `HR`, `HOD`, `EMPLOYEE`, `MANAGER`, `VENDOR`).
Authentication is handled via custom JWTs (issued by the Express backend).

**Important Architecture Note:**
Because the backend uses the `@prisma/client` with a single server connection string, Prisma bypasses RLS by default (it connects as a superuser/service role).
To enforce RLS at the database level, we must either:
1. Pass the user's JWT down to the Postgres connection using Prisma Client Extensions (setting `set_config('request.jwt.claims', ...)`) before executing queries.
2. Rely entirely on the Application layer (Express middleware / RBAC which we already have in `rbac.ts`) for data isolation, and only use RLS if the frontend queries Supabase directly (which it currently doesn't—it goes through the Express backend).

Assuming we implement RLS via Prisma extensions (or for direct Supabase API access), here are the policies:

## 2. Table Policies

### `User` and `Employee` Tables
- **Read:**
  - `EMPLOYEE`: Can only read their own row (where `id = auth.uid()` or `email = jwt.email`).
  - `MANAGER`: Can read their own row AND rows of employees where `reportingManagerId` matches their `EMPNO`.
  - `HOD`: Can read all employee rows where `department_id` matches their own `department_id`.
  - `HR` / `ADMIN`: Can read all rows.
- **Write/Update:**
  - `EMPLOYEE`: Can update their own basic profile fields (phone, emergency contact).
  - `HR` / `ADMIN`: Full update privileges.

### `Payslip` and `OfferLetter` Tables
- **Read:**
  - `EMPLOYEE`: Can read where `employee_id = auth.empno()`.
  - `HR` / `ADMIN`: Can read all.
- **Write:**
  - `HR` / `ADMIN` only.

### `Attendance` and `LeaveRequest` Tables
- **Read:**
  - `EMPLOYEE`: Own records only.
  - `MANAGER`: Direct reports' records.
  - `HR` / `ADMIN`: All records.
- **Write:**
  - `EMPLOYEE`: Can insert own leave requests, own attendance clock-ins.
  - `MANAGER`: Can update `status` of leave requests for direct reports.
  - `HR` / `ADMIN`: Can insert/update all.

### `Department` Table
- **Read:**
  - Open to all authenticated users (read-only lookup table).
- **Write:**
  - `ADMIN` only.

## 3. Implementation Steps
1. **Enable RLS on all tables:**
   ```sql
   ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "Employee" ENABLE ROW LEVEL SECURITY;
   -- etc...
   ```
2. **Define Auth Helpers in Postgres:**
   Since we use custom JWTs, we will read claims via `current_setting('request.jwt.claims', true)::json`.
3. **Write the Policies:**
   ```sql
   CREATE POLICY "Employees can view own data" ON "Employee"
   FOR SELECT USING (
     email = (current_setting('request.jwt.claims', true)::json->>'email')
   );
   ```
4. **Update Backend Prisma Client:**
   Implement a Prisma Client Extension to inject the JWT context into every request:
   ```typescript
   prisma.$extends({
     query: {
       async $allOperations({ args, query }) {
         // Execute `SET LOCAL request.jwt.claims = '...'` before query
       }
     }
   })
   ```
