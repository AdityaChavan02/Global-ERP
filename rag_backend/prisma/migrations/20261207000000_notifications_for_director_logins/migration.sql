-- Director logins have no employee record; without this their approval notifications were silently dropped.
ALTER TABLE "hr_notifications" DROP CONSTRAINT IF EXISTS "hr_notifications_recipient_employee_id_fkey";
