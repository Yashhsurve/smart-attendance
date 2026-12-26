-- ============================================================================
-- remove_demo_data.sql
-- Safely removes ALL fake demo rows created by supabase/seed_demo.sql.
--
-- SAFETY GUARANTEE:
-- Deletes ONLY rows whose IDs belong to the deterministic demo UUID namespace:
--   00000000-d000-4000-8000-%
-- Your real Admin, Staff, Kiosk accounts, Campus Settings, Departments, Shifts,
-- Holidays, Attendance Records, and Audit Logs are NEVER touched.
-- ============================================================================

BEGIN;

-- Temporarily pause immutability trigger ONLY inside this transaction to remove
-- fake demo audit log rows, then immediately re-enable it below.
ALTER TABLE public.attendance_audit_logs DISABLE TRIGGER trg_audit_logs_immutable;

DELETE FROM public.attendance_audit_logs
WHERE id::text LIKE '00000000-d000-4000-8000-%'
   OR staff_id::text LIKE '00000000-d000-4000-8000-%'
   OR actor_id::text LIKE '00000000-d000-4000-8000-%';

ALTER TABLE public.attendance_audit_logs ENABLE TRIGGER trg_audit_logs_immutable;

-- Remove dependent demo records in safe foreign-key order
DELETE FROM public.attendance_scan_events
WHERE id::text LIKE '00000000-d000-4000-8000-%'
   OR staff_id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.attendance_corrections
WHERE id::text LIKE '00000000-d000-4000-8000-%'
   OR staff_id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.leave_requests
WHERE id::text LIKE '00000000-d000-4000-8000-%'
   OR staff_id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.attendance_records
WHERE staff_id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.staff_devices
WHERE staff_id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.staff_profiles
WHERE id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.profiles
WHERE id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM auth.users
WHERE id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.holidays
WHERE id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.shifts
WHERE id::text LIKE '00000000-d000-4000-8000-%';

DELETE FROM public.departments
WHERE id::text LIKE '00000000-d000-4000-8000-%';

COMMIT;
