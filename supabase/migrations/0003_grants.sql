-- ============================================================================
-- 0003_grants.sql
-- Least-privilege PostgreSQL GRANTs for Supabase Data API roles.
-- - anon: NO access to any table, sequence, or custom function.
-- - authenticated: ONLY the exact table verbs required by RLS policies.
--   NO GRANT ALL. Audit logs, attendance records, and scan events stay
--   strictly read-only for authenticated users.
-- - service_role: ONLY what server-side Next.js routes and atomic RPCs need.
--   Audit logs and scan events stay append-only (SELECT, INSERT only).
-- - Row Level Security (RLS) remains enabled on every table.
-- ============================================================================

-- 1. Schema usage (nothing for anon)
REVOKE ALL ON SCHEMA public FROM anon;
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- 2. Clear any pre-existing table privileges on all 13 app tables
REVOKE ALL ON TABLE
  public.campus_settings,
  public.departments,
  public.shifts,
  public.profiles,
  public.staff_profiles,
  public.kiosks,
  public.staff_devices,
  public.holidays,
  public.attendance_records,
  public.attendance_scan_events,
  public.leave_requests,
  public.attendance_corrections,
  public.attendance_audit_logs
FROM PUBLIC, anon, authenticated;

-- 3. authenticated role — strictly matched to RLS policies in 0002_rls_and_storage.sql
-- Read-only lookup/history tables for clients:
GRANT SELECT ON TABLE public.attendance_records TO authenticated;
GRANT SELECT ON TABLE public.attendance_scan_events TO authenticated;
GRANT SELECT ON TABLE public.attendance_audit_logs TO authenticated;

-- campus_settings: active ready users read; active admin updates
GRANT SELECT, UPDATE ON TABLE public.campus_settings TO authenticated;

-- profiles: own row read (even if inactive/must_change_password); admin reads/updates
-- (Inserts happen strictly in server routes with service_role; no hard deletes.)
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

-- staff_profiles: own/admin reads; admin inserts/updates (no hard deletes)
GRANT SELECT, INSERT, UPDATE ON TABLE public.staff_profiles TO authenticated;

-- kiosks: admin manages; kiosk reads/updates own heartbeat (guard trigger enforced)
GRANT SELECT, INSERT, UPDATE ON TABLE public.kiosks TO authenticated;

-- staff_devices: own/admin reads; admin revokes (server registers new devices)
GRANT SELECT, UPDATE ON TABLE public.staff_devices TO authenticated;

-- leave_requests: staff reads own, inserts pending, cancels own pending (guard trigger enforced)
-- (Approvals/rejections happen ONLY via server routes -> atomic Postgres RPC.)
GRANT SELECT, INSERT, UPDATE ON TABLE public.leave_requests TO authenticated;

-- attendance_corrections: staff reads own, inserts pending (NO client updates/deletes)
GRANT SELECT, INSERT ON TABLE public.attendance_corrections TO authenticated;

-- Admin-managed reference tables (RLS restricts writes to active ready admins)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.departments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shifts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.holidays TO authenticated;

-- 4. service_role — server-only routes using SUPABASE_SECRET_KEY
REVOKE ALL ON TABLE
  public.campus_settings,
  public.departments,
  public.shifts,
  public.profiles,
  public.staff_profiles,
  public.kiosks,
  public.staff_devices,
  public.holidays,
  public.attendance_records,
  public.attendance_scan_events,
  public.leave_requests,
  public.attendance_corrections,
  public.attendance_audit_logs
FROM service_role;

-- Append-only immutable tables (never UPDATE or DELETE even from server routes)
GRANT SELECT, INSERT ON TABLE public.attendance_audit_logs TO service_role;
GRANT SELECT, INSERT ON TABLE public.attendance_scan_events TO service_role;

-- Operational tables (no hard delete on history/identity tables)
GRANT SELECT, INSERT, UPDATE ON TABLE public.campus_settings TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.staff_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.kiosks TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.staff_devices TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.attendance_records TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.leave_requests TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.attendance_corrections TO service_role;

-- Reference tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.departments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shifts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.holidays TO service_role;

-- 5. Function execute grants (explicitly deny anon & PUBLIC)
REVOKE ALL ON FUNCTION public.is_active_ready_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_ready_user() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.compute_attendance_metrics(uuid, date, timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_attendance_metrics(uuid, date, timestamptz, timestamptz, text) TO service_role;

REVOKE ALL ON FUNCTION public.review_leave_request(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_leave_request(uuid, uuid, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.review_attendance_correction(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_attendance_correction(uuid, uuid, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.apply_manual_attendance_edit(uuid, date, uuid, timestamptz, timestamptz, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_manual_attendance_edit(uuid, date, uuid, timestamptz, timestamptz, text, text) TO service_role;
