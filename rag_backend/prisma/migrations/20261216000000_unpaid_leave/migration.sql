-- Unpaid leave: applied for and approved like earned leave, paid as loss of pay. Safe to run twice.
ALTER TYPE "LeaveType" ADD VALUE IF NOT EXISTS 'UNPAID';
