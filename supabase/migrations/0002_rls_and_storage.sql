-- ============================================================================
-- 0002_rls_and_storage.sql
-- Row Level Security (RLS) on every table + private staff-photos bucket
-- Universal gate: inactive users & must_change_password=true are rejected
-- (except reading their own profiles row so middleware/UI can redirect them).
-- ============================================================================

-- Enable RLS on every table (deny-by-default)
ALTER TABLE public.campus_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kiosks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_scan_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. campus_settings
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS campus_settings_select ON public.campus_settings;
CREATE POLICY campus_settings_select ON public.campus_settings
  FOR SELECT TO authenticated
  USING (public.is_active_ready_user());

DROP POLICY IF EXISTS campus_settings_update_admin ON public.campus_settings;
CREATE POLICY campus_settings_update_admin ON public.campus_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. departments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS departments_select ON public.departments;
CREATE POLICY departments_select ON public.departments
  FOR SELECT TO authenticated
  USING (public.is_admin() OR public.get_my_role() = 'staff');

DROP POLICY IF EXISTS departments_insert_admin ON public.departments;
CREATE POLICY departments_insert_admin ON public.departments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS departments_update_admin ON public.departments;
CREATE POLICY departments_update_admin ON public.departments
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS departments_delete_admin ON public.departments;
CREATE POLICY departments_delete_admin ON public.departments
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. shifts
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS shifts_select ON public.shifts;
CREATE POLICY shifts_select ON public.shifts
  FOR SELECT TO authenticated
  USING (public.is_admin() OR public.get_my_role() = 'staff');

DROP POLICY IF EXISTS shifts_insert_admin ON public.shifts;
CREATE POLICY shifts_insert_admin ON public.shifts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS shifts_update_admin ON public.shifts;
CREATE POLICY shifts_update_admin ON public.shifts
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS shifts_delete_admin ON public.shifts;
CREATE POLICY shifts_delete_admin ON public.shifts
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. profiles
-- Users may read their OWN row even when must_change_password=true or inactive
-- so middleware/UI can show "Account Deactivated" or redirect to /change-password.
-- All writes go through server routes or active ready admins.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
CREATE POLICY profiles_select_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS profiles_update_admin ON public.profiles;
CREATE POLICY profiles_update_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. staff_profiles (no hard delete!)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS staff_profiles_select_own_or_admin ON public.staff_profiles;
CREATE POLICY staff_profiles_select_own_or_admin ON public.staff_profiles
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (id = auth.uid() AND public.get_my_role() = 'staff')
  );

DROP POLICY IF EXISTS staff_profiles_insert_admin ON public.staff_profiles;
CREATE POLICY staff_profiles_insert_admin ON public.staff_profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS staff_profiles_update_admin ON public.staff_profiles;
CREATE POLICY staff_profiles_update_admin ON public.staff_profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. kiosks (kiosk can read/update heartbeat only on own row)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS kiosks_select_admin_or_own ON public.kiosks;
CREATE POLICY kiosks_select_admin_or_own ON public.kiosks
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (id = auth.uid() AND public.get_my_role() = 'kiosk')
  );

DROP POLICY IF EXISTS kiosks_insert_admin ON public.kiosks;
CREATE POLICY kiosks_insert_admin ON public.kiosks
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS kiosks_update_admin_or_own ON public.kiosks;
CREATE POLICY kiosks_update_admin_or_own ON public.kiosks
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR (id = auth.uid() AND public.get_my_role() = 'kiosk')
  )
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND public.get_my_role() = 'kiosk')
  );

-- ----------------------------------------------------------------------------
-- 7. staff_devices (registered via server API; admin can read & revoke)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS staff_devices_select_own_or_admin ON public.staff_devices;
CREATE POLICY staff_devices_select_own_or_admin ON public.staff_devices
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (staff_id = auth.uid() AND public.get_my_role() = 'staff')
  );

DROP POLICY IF EXISTS staff_devices_update_admin ON public.staff_devices;
CREATE POLICY staff_devices_update_admin ON public.staff_devices
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. holidays
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS holidays_select ON public.holidays;
CREATE POLICY holidays_select ON public.holidays
  FOR SELECT TO authenticated
  USING (public.is_admin() OR public.get_my_role() = 'staff');

DROP POLICY IF EXISTS holidays_insert_admin ON public.holidays;
CREATE POLICY holidays_insert_admin ON public.holidays
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS holidays_update_admin ON public.holidays;
CREATE POLICY holidays_update_admin ON public.holidays
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS holidays_delete_admin ON public.holidays;
CREATE POLICY holidays_delete_admin ON public.holidays
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. attendance_records
-- Read only from clients! Writes happen exclusively via server API / atomic RPCs.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS attendance_records_select_own_or_admin ON public.attendance_records;
CREATE POLICY attendance_records_select_own_or_admin ON public.attendance_records
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (staff_id = auth.uid() AND public.get_my_role() = 'staff')
  );

-- ----------------------------------------------------------------------------
-- 10. attendance_scan_events (read only from clients; server writes)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS scan_events_select_own_or_admin ON public.attendance_scan_events;
CREATE POLICY scan_events_select_own_or_admin ON public.attendance_scan_events
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (staff_id = auth.uid() AND public.get_my_role() = 'staff')
  );

-- ----------------------------------------------------------------------------
-- 11. leave_requests
-- Approvals/rejections happen ONLY via server routes -> atomic Postgres RPC.
-- Staff may INSERT pending (with NULL review fields) & cancel own pending only.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS leave_requests_select_own_or_admin ON public.leave_requests;
CREATE POLICY leave_requests_select_own_or_admin ON public.leave_requests
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (staff_id = auth.uid() AND public.get_my_role() = 'staff')
  );

DROP POLICY IF EXISTS leave_requests_insert_staff ON public.leave_requests;
CREATE POLICY leave_requests_insert_staff ON public.leave_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    staff_id = auth.uid()
    AND public.get_my_role() = 'staff'
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND review_comment IS NULL
  );

DROP POLICY IF EXISTS leave_requests_cancel_own_pending ON public.leave_requests;
CREATE POLICY leave_requests_cancel_own_pending ON public.leave_requests
  FOR UPDATE TO authenticated
  USING (
    staff_id = auth.uid()
    AND public.get_my_role() = 'staff'
    AND status = 'pending'
  )
  WITH CHECK (
    staff_id = auth.uid()
    AND public.get_my_role() = 'staff'
    AND status = 'cancelled'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND review_comment IS NULL
  );

-- ----------------------------------------------------------------------------
-- 12. attendance_corrections
-- NO client updates allowed! Approvals/rejections ONLY via server API -> RPC.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS corrections_select_own_or_admin ON public.attendance_corrections;
CREATE POLICY corrections_select_own_or_admin ON public.attendance_corrections
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (staff_id = auth.uid() AND public.get_my_role() = 'staff')
  );

DROP POLICY IF EXISTS corrections_insert_staff ON public.attendance_corrections;
CREATE POLICY corrections_insert_staff ON public.attendance_corrections
  FOR INSERT TO authenticated
  WITH CHECK (
    staff_id = auth.uid()
    AND public.get_my_role() = 'staff'
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND review_comment IS NULL
  );

-- ----------------------------------------------------------------------------
-- 13. attendance_audit_logs (admin read-only; writes only inside atomic RPCs)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_select_admin ON public.attendance_audit_logs;
CREATE POLICY audit_logs_select_admin ON public.attendance_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 14. Storage bucket: staff-photos (private, 2 MB limit, JPEG/PNG/WebP)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'staff-photos',
  'staff-photos',
  false,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS staff_photos_select ON storage.objects;
CREATE POLICY staff_photos_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'staff-photos'
    AND (
      public.is_admin()
      OR (
        public.get_my_role() = 'staff'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS staff_photos_insert_admin ON storage.objects;
CREATE POLICY staff_photos_insert_admin ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'staff-photos' AND public.is_admin());

DROP POLICY IF EXISTS staff_photos_update_admin ON storage.objects;
CREATE POLICY staff_photos_update_admin ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'staff-photos' AND public.is_admin())
  WITH CHECK (bucket_id = 'staff-photos' AND public.is_admin());

DROP POLICY IF EXISTS staff_photos_delete_admin ON storage.objects;
CREATE POLICY staff_photos_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'staff-photos' AND public.is_admin());
