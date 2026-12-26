-- ============================================================================
-- 0001_initial_schema.sql
-- Smart Staff Attendance System (QR-based PWA)
-- Core tables, constraints, indexes, triggers, helper & atomic RPC functions
-- ============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Generic updated_at trigger function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. campus_settings (singleton row id = 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campus_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  college_name text NOT NULL DEFAULT 'My College',
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  campus_lat double precision NOT NULL DEFAULT 19.0760
    CHECK (campus_lat BETWEEN -90 AND 90),
  campus_lng double precision NOT NULL DEFAULT 72.8777
    CHECK (campus_lng BETWEEN -180 AND 180),
  campus_radius_meters integer NOT NULL DEFAULT 150
    CHECK (campus_radius_meters BETWEEN 10 AND 5000),
  max_gps_accuracy_meters integer NOT NULL DEFAULT 100
    CHECK (max_gps_accuracy_meters BETWEEN 10 AND 1000),
  qr_rotation_seconds integer NOT NULL DEFAULT 30
    CHECK (qr_rotation_seconds BETWEEN 10 AND 300),
  qr_grace_seconds integer NOT NULL DEFAULT 10
    CHECK (qr_grace_seconds BETWEEN 0 AND 60),
  min_checkout_gap_minutes integer NOT NULL DEFAULT 5
    CHECK (min_checkout_gap_minutes BETWEEN 1 AND 180),
  default_shift_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

-- ----------------------------------------------------------------------------
-- 2. departments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (length(trim(code)) BETWEEN 1 AND 20),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 120),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. shifts
-- Defaults: 09:00-17:00, 15m grace, 90m late=half_day, <4h=review, <7h=half_day
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 100),
  start_time time NOT NULL DEFAULT '09:00:00',
  end_time time NOT NULL DEFAULT '17:00:00',
  grace_minutes integer NOT NULL DEFAULT 15
    CHECK (grace_minutes BETWEEN 0 AND 180),
  late_half_day_after_minutes integer NOT NULL DEFAULT 90
    CHECK (late_half_day_after_minutes BETWEEN 0 AND 480),
  half_day_threshold_minutes integer NOT NULL DEFAULT 240
    CHECK (half_day_threshold_minutes BETWEEN 30 AND 720),
  full_day_threshold_minutes integer NOT NULL DEFAULT 420
    CHECK (full_day_threshold_minutes BETWEEN 60 AND 960),
  working_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6}'
    CHECK (
      cardinality(working_days) >= 1
      AND working_days <@ ARRAY[1,2,3,4,5,6,7]::smallint[]
    ),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (full_day_threshold_minutes >= half_day_threshold_minutes),
  CHECK (late_half_day_after_minutes >= grace_minutes)
);

-- Add circular FK from campus_settings.default_shift_id -> shifts(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'campus_settings_default_shift_fk'
  ) THEN
    ALTER TABLE public.campus_settings
      ADD CONSTRAINT campus_settings_default_shift_fk
      FOREIGN KEY (default_shift_id) REFERENCES public.shifts(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. profiles (1:1 with auth.users; 'student' role reserved for future)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 150),
  role text NOT NULL CHECK (role IN ('admin', 'staff', 'kiosk', 'student')),
  avatar_path text,
  must_change_password boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  deactivated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Complete FK for campus_settings.updated_by
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'campus_settings_updated_by_fk'
  ) THEN
    ALTER TABLE public.campus_settings
      ADD CONSTRAINT campus_settings_updated_by_fk
      FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. staff_profiles (staff-specific details; soft-delete only via profiles.is_active)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  employee_code text NOT NULL UNIQUE CHECK (length(trim(employee_code)) BETWEEN 2 AND 40),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  shift_id uuid NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  designation text NOT NULL CHECK (length(trim(designation)) BETWEEN 2 AND 100),
  appointment_type text NOT NULL
    CHECK (appointment_type IN ('permanent', 'temporary', 'visiting', 'contract')),
  gender text
    CHECK (gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  phone text,
  address text,
  joined_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
  left_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (left_on IS NULL OR left_on >= joined_on)
);

-- ----------------------------------------------------------------------------
-- 6. kiosks (QR display screens; location_type='classroom' ready for future lectures)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kiosks (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  kiosk_code text NOT NULL UNIQUE CHECK (length(trim(kiosk_code)) BETWEEN 2 AND 40),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  location_type text NOT NULL DEFAULT 'campus_gate'
    CHECK (location_type IN ('campus_gate', 'department', 'classroom')),
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  override_lat double precision CHECK (override_lat IS NULL OR override_lat BETWEEN -90 AND 90),
  override_lng double precision CHECK (override_lng IS NULL OR override_lng BETWEEN -180 AND 180),
  override_radius_meters integer
    CHECK (override_radius_meters IS NULL OR override_radius_meters BETWEEN 10 AND 5000),
  is_active boolean NOT NULL DEFAULT true,
  last_heartbeat_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((override_lat IS NULL) = (override_lng IS NULL))
);

-- ----------------------------------------------------------------------------
-- 7. staff_devices (strict 1:1 between active staff and active device)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  device_token_hash text NOT NULL CHECK (length(device_token_hash) >= 32),
  device_label text,
  user_agent text,
  is_active boolean NOT NULL DEFAULT true,
  registered_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoke_reason text
);

-- One active device per staff member
CREATE UNIQUE INDEX IF NOT EXISTS one_active_device_per_staff
  ON public.staff_devices (staff_id)
  WHERE is_active = true;

-- One active staff account per physical browser/device token
CREATE UNIQUE INDEX IF NOT EXISTS one_active_staff_per_device
  ON public.staff_devices (device_token_hash)
  WHERE is_active = true;

-- ----------------------------------------------------------------------------
-- 8. holidays
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL UNIQUE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  holiday_type text NOT NULL DEFAULT 'college'
    CHECK (holiday_type IN ('public', 'college', 'restricted')),
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. attendance_records (1 row per staff member per day in Asia/Kolkata)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  attendance_date date NOT NULL,
  shift_id uuid NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  check_in_at timestamptz,
  check_out_at timestamptz,
  check_in_kiosk_id uuid REFERENCES public.kiosks(id) ON DELETE SET NULL,
  check_out_kiosk_id uuid REFERENCES public.kiosks(id) ON DELETE SET NULL,
  check_in_lat double precision,
  check_in_lng double precision,
  check_in_distance_m integer,
  check_out_lat double precision,
  check_out_lng double precision,
  check_out_distance_m integer,
  status text NOT NULL
    CHECK (status IN (
      'present',
      'late',
      'half_day',
      'absent',
      'on_leave',
      'holiday',
      'weekend',
      'missing_checkout'
    )),
  needs_review boolean NOT NULL DEFAULT false,
  late_minutes integer NOT NULL DEFAULT 0 CHECK (late_minutes >= 0),
  work_minutes integer CHECK (work_minutes IS NULL OR work_minutes >= 0),
  source text NOT NULL DEFAULT 'qr'
    CHECK (source IN ('qr', 'manual_correction', 'leave_approval', 'system')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, attendance_date),
  CHECK (check_out_at IS NULL OR check_in_at IS NULL OR check_out_at >= check_in_at)
);

-- ----------------------------------------------------------------------------
-- 10. attendance_scan_events (append-only log of all scan attempts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_scan_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  kiosk_id uuid REFERENCES public.kiosks(id) ON DELETE SET NULL,
  device_id uuid REFERENCES public.staff_devices(id) ON DELETE SET NULL,
  token_nonce text,
  action text NOT NULL CHECK (action IN ('check_in', 'check_out', 'rejected')),
  outcome text NOT NULL CHECK (outcome IN (
    'ok',
    'expired_qr',
    'invalid_signature',
    'device_mismatch',
    'device_bound_to_other_staff',
    'outside_radius',
    'poor_gps_accuracy',
    'duplicate_scan',
    'already_completed',
    'inactive_staff',
    'password_change_required'
  )),
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  distance_m integer,
  scanned_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 11. leave_requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  leave_type text NOT NULL
    CHECK (leave_type IN ('casual', 'sick', 'earned', 'duty', 'unpaid', 'other')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_half_day boolean NOT NULL DEFAULT false,
  total_days numeric(4,1) NOT NULL CHECK (total_days > 0),
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (NOT is_half_day OR (start_date = end_date AND total_days = 0.5))
);

-- ----------------------------------------------------------------------------
-- 12. attendance_corrections
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  attendance_record_id uuid REFERENCES public.attendance_records(id) ON DELETE RESTRICT,
  target_date date NOT NULL,
  requested_check_in_at timestamptz,
  requested_check_out_at timestamptz,
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    requested_check_in_at IS NOT NULL OR requested_check_out_at IS NOT NULL
  ),
  CHECK (
    requested_check_out_at IS NULL
    OR requested_check_in_at IS NULL
    OR requested_check_out_at >= requested_check_in_at
  )
);

-- ----------------------------------------------------------------------------
-- 13. attendance_audit_logs (immutable append-only log)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_record_id uuid REFERENCES public.attendance_records(id) ON DELETE RESTRICT,
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  target_date date NOT NULL,
  correction_id uuid REFERENCES public.attendance_corrections(id) ON DELETE SET NULL,
  leave_id uuid REFERENCES public.leave_requests(id) ON DELETE SET NULL,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN (
    'manual_create',
    'manual_update',
    'correction_approved',
    'correction_rejected',
    'leave_approved',
    'leave_rejected',
    'leave_override'
  )),
  old_values jsonb,
  new_values jsonb NOT NULL,
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_role_active
  ON public.profiles (role, is_active);

CREATE INDEX IF NOT EXISTS idx_staff_profiles_department
  ON public.staff_profiles (department_id);

CREATE INDEX IF NOT EXISTS idx_staff_profiles_shift
  ON public.staff_profiles (shift_id);

CREATE INDEX IF NOT EXISTS idx_attendance_records_date
  ON public.attendance_records (attendance_date DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_records_staff_date
  ON public.attendance_records (staff_id, attendance_date DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_records_status_date
  ON public.attendance_records (status, attendance_date DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_records_needs_review
  ON public.attendance_records (attendance_date DESC)
  WHERE needs_review = true;

CREATE INDEX IF NOT EXISTS idx_scan_events_staff_time
  ON public.attendance_scan_events (staff_id, scanned_at DESC);

CREATE INDEX IF NOT EXISTS idx_scan_events_nonce
  ON public.attendance_scan_events (token_nonce)
  WHERE token_nonce IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leave_requests_staff_status
  ON public.leave_requests (staff_id, status);

CREATE INDEX IF NOT EXISTS idx_leave_requests_dates
  ON public.leave_requests (start_date, end_date)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_corrections_status
  ON public.attendance_corrections (status, target_date DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_staff_date
  ON public.attendance_audit_logs (staff_id, target_date DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.attendance_audit_logs (created_at DESC);

-- ----------------------------------------------------------------------------
-- updated_at triggers
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_campus_settings_updated_at ON public.campus_settings;
CREATE TRIGGER trg_campus_settings_updated_at
  BEFORE UPDATE ON public.campus_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_departments_updated_at ON public.departments;
CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shifts_updated_at ON public.shifts;
CREATE TRIGGER trg_shifts_updated_at
  BEFORE UPDATE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_staff_profiles_updated_at ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_updated_at
  BEFORE UPDATE ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_kiosks_updated_at ON public.kiosks;
CREATE TRIGGER trg_kiosks_updated_at
  BEFORE UPDATE ON public.kiosks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_records_updated_at ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_leave_requests_updated_at ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_updated_at
  BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_corrections_updated_at ON public.attendance_corrections;
CREATE TRIGGER trg_attendance_corrections_updated_at
  BEFORE UPDATE ON public.attendance_corrections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Immutability guard on attendance_audit_logs (no UPDATE or DELETE ever)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'attendance_audit_logs is append-only and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.attendance_audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.attendance_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ----------------------------------------------------------------------------
-- Security Helper Functions (used by RLS policies)
-- Rejects inactive users AND users with must_change_password = true
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_ready_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT (p.is_active = true AND p.must_change_password = false)
      FROM public.profiles p
      WHERE p.id = auth.uid()
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
    AND p.must_change_password = false;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(public.get_my_role() = 'admin', false);
$$;

-- Restrict helper execution to authenticated callers
REVOKE ALL ON FUNCTION public.is_active_ready_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_ready_user() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Guard: staff can ONLY cancel their own pending leave (cannot touch review fields)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_leave_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Trusted backend (service_role or atomic SECURITY DEFINER RPC) bypasses client guard
  IF current_setting('app.trusted_rpc', true) = 'true'
     OR COALESCE(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Direct client updates are only allowed for a staff member cancelling their own pending leave
  IF NOT public.is_active_ready_user() THEN
    RAISE EXCEPTION 'Account is inactive or must change password first';
  END IF;

  IF OLD.staff_id <> auth.uid() THEN
    RAISE EXCEPTION 'You can only cancel your own leave requests';
  END IF;

  IF OLD.status <> 'pending' OR NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Only pending leave requests can be cancelled directly';
  END IF;

  IF NEW.staff_id IS DISTINCT FROM OLD.staff_id
    OR NEW.leave_type IS DISTINCT FROM OLD.leave_type
    OR NEW.start_date IS DISTINCT FROM OLD.start_date
    OR NEW.end_date IS DISTINCT FROM OLD.end_date
    OR NEW.is_half_day IS DISTINCT FROM OLD.is_half_day
    OR NEW.total_days IS DISTINCT FROM OLD.total_days
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
    OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
    OR NEW.review_comment IS DISTINCT FROM OLD.review_comment
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify leave details or review fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_leave_update ON public.leave_requests;
CREATE TRIGGER trg_guard_leave_update
  BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_leave_request_update();

-- ----------------------------------------------------------------------------
-- Guard: kiosks may only update their own last_heartbeat_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_kiosk_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_rpc', true) = 'true'
     OR COALESCE(auth.role(), '') = 'service_role'
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF OLD.id <> auth.uid() OR NOT public.is_active_ready_user() THEN
    RAISE EXCEPTION 'Not authorized to update kiosk';
  END IF;

  IF NEW.kiosk_code IS DISTINCT FROM OLD.kiosk_code
    OR NEW.name IS DISTINCT FROM OLD.name
    OR NEW.location_type IS DISTINCT FROM OLD.location_type
    OR NEW.department_id IS DISTINCT FROM OLD.department_id
    OR NEW.override_lat IS DISTINCT FROM OLD.override_lat
    OR NEW.override_lng IS DISTINCT FROM OLD.override_lng
    OR NEW.override_radius_meters IS DISTINCT FROM OLD.override_radius_meters
    OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Kiosk can only update heartbeat timestamp';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_kiosk_update ON public.kiosks;
CREATE TRIGGER trg_guard_kiosk_update
  BEFORE UPDATE ON public.kiosks
  FOR EACH ROW EXECUTE FUNCTION public.guard_kiosk_update();

-- ----------------------------------------------------------------------------
-- Helper: calculate late_minutes, work_minutes, status, needs_review
-- Rules:
--   - Missing check-out on a past date (IST) -> missing_checkout + needs_review = true
--   - Work time < half_day_threshold_minutes (4h) -> half_day + needs_review = true
--   - Work time < full_day_threshold_minutes (7h) -> half_day
--   - Late > late_half_day_after_minutes (90m) -> half_day
--   - Late > grace_minutes (15m) -> late
--   - Otherwise -> present
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_attendance_metrics(
  p_shift_id uuid,
  p_attendance_date date,
  p_check_in_at timestamptz,
  p_check_out_at timestamptz,
  p_timezone text DEFAULT 'Asia/Kolkata'
)
RETURNS TABLE (
  status text,
  late_minutes integer,
  work_minutes integer,
  needs_review boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shift public.shifts%ROWTYPE;
  v_shift_start timestamptz;
  v_today date;
  v_late integer := 0;
  v_work integer := NULL;
  v_status text := 'present';
  v_needs_review boolean := false;
BEGIN
  SELECT * INTO v_shift FROM public.shifts WHERE id = p_shift_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shift not found: %', p_shift_id;
  END IF;

  v_today := (now() AT TIME ZONE p_timezone)::date;

  IF p_check_in_at IS NULL THEN
    RETURN QUERY SELECT 'absent'::text, 0, NULL::integer, false;
    RETURN;
  END IF;

  -- Interpret shift start_time on p_attendance_date in campus timezone (IST)
  v_shift_start := ((p_attendance_date::timestamp + v_shift.start_time) AT TIME ZONE p_timezone);

  v_late := GREATEST(0, floor(extract(epoch FROM (p_check_in_at - v_shift_start)) / 60)::integer);

  IF v_late > v_shift.late_half_day_after_minutes THEN
    v_status := 'half_day';
  ELSIF v_late > v_shift.grace_minutes THEN
    v_status := 'late';
  ELSE
    v_status := 'present';
  END IF;

  IF p_check_out_at IS NULL THEN
    -- Only flag missing_checkout once the calendar day has passed in IST
    IF p_attendance_date < v_today THEN
      v_status := 'missing_checkout';
      v_needs_review := true;
    END IF;
  ELSE
    v_work := GREATEST(0, floor(extract(epoch FROM (p_check_out_at - p_check_in_at)) / 60)::integer);

    IF v_work < v_shift.half_day_threshold_minutes THEN
      v_status := 'half_day';
      v_needs_review := true;
    ELSIF v_work < v_shift.full_day_threshold_minutes THEN
      v_status := 'half_day';
    END IF;
  END IF;

  RETURN QUERY SELECT v_status, v_late, v_work, v_needs_review;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_attendance_metrics(uuid, date, timestamptz, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compute_attendance_metrics(uuid, date, timestamptz, timestamptz, text) TO service_role;

-- ----------------------------------------------------------------------------
-- Atomic RPC 1: Approve or Reject Leave Request + Audit Log in one transaction
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_leave_request(
  p_leave_id uuid,
  p_actor_id uuid,
  p_decision text,
  p_review_comment text DEFAULT NULL
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_old public.leave_requests%ROWTYPE;
  v_new public.leave_requests%ROWTYPE;
BEGIN
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.role <> 'admin' OR NOT v_actor.is_active OR v_actor.must_change_password THEN
    RAISE EXCEPTION 'Actor must be an active admin with password changed';
  END IF;

  SELECT * INTO v_old FROM public.leave_requests WHERE id = p_leave_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request not found';
  END IF;

  IF v_old.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending leave requests can be reviewed (current: %)', v_old.status;
  END IF;

  -- Mark this transaction as running inside a trusted server-only RPC
  PERFORM set_config('app.trusted_rpc', 'true', true);

  UPDATE public.leave_requests
  SET status = p_decision,
      reviewed_by = p_actor_id,
      reviewed_at = now(),
      review_comment = NULLIF(trim(COALESCE(p_review_comment, '')), '')
  WHERE id = p_leave_id
  RETURNING * INTO v_new;

  INSERT INTO public.attendance_audit_logs (
    attendance_record_id,
    staff_id,
    target_date,
    leave_id,
    actor_id,
    action,
    old_values,
    new_values,
    reason
  ) VALUES (
    NULL,
    v_new.staff_id,
    v_new.start_date,
    v_new.id,
    p_actor_id,
    CASE WHEN p_decision = 'approved' THEN 'leave_approved' ELSE 'leave_rejected' END,
    to_jsonb(v_old),
    to_jsonb(v_new),
    COALESCE(NULLIF(trim(COALESCE(p_review_comment, '')), ''), 'Leave request ' || p_decision)
  );

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.review_leave_request(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_leave_request(uuid, uuid, text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- Atomic RPC 2: Approve or Reject Attendance Correction + Record + Audit Log
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_attendance_correction(
  p_correction_id uuid,
  p_actor_id uuid,
  p_decision text,
  p_review_comment text DEFAULT NULL
)
RETURNS public.attendance_corrections
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_corr public.attendance_corrections%ROWTYPE;
  v_corr_new public.attendance_corrections%ROWTYPE;
  v_rec_old public.attendance_records%ROWTYPE;
  v_rec_new public.attendance_records%ROWTYPE;
  v_has_rec boolean := false;
  v_shift_id uuid;
  v_tz text;
  v_check_in timestamptz;
  v_check_out timestamptz;
  v_metrics record;
  v_reason text;
BEGIN
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.role <> 'admin' OR NOT v_actor.is_active OR v_actor.must_change_password THEN
    RAISE EXCEPTION 'Actor must be an active admin with password changed';
  END IF;

  SELECT * INTO v_corr FROM public.attendance_corrections WHERE id = p_correction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Correction request not found';
  END IF;

  IF v_corr.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending corrections can be reviewed (current: %)', v_corr.status;
  END IF;

  v_reason := COALESCE(NULLIF(trim(COALESCE(p_review_comment, '')), ''), v_corr.reason);

  UPDATE public.attendance_corrections
  SET status = p_decision,
      reviewed_by = p_actor_id,
      reviewed_at = now(),
      review_comment = NULLIF(trim(COALESCE(p_review_comment, '')), '')
  WHERE id = p_correction_id
  RETURNING * INTO v_corr_new;

  IF p_decision = 'rejected' THEN
    INSERT INTO public.attendance_audit_logs (
      attendance_record_id,
      staff_id,
      target_date,
      correction_id,
      actor_id,
      action,
      old_values,
      new_values,
      reason
    ) VALUES (
      v_corr.attendance_record_id,
      v_corr.staff_id,
      v_corr.target_date,
      v_corr.id,
      p_actor_id,
      'correction_rejected',
      to_jsonb(v_corr),
      to_jsonb(v_corr_new),
      v_reason
    );
    RETURN v_corr_new;
  END IF;

  SELECT timezone INTO v_tz FROM public.campus_settings WHERE id = 1;
  v_tz := COALESCE(v_tz, 'Asia/Kolkata');

  SELECT * INTO v_rec_old
  FROM public.attendance_records
  WHERE staff_id = v_corr.staff_id
    AND attendance_date = v_corr.target_date
  FOR UPDATE;
  v_has_rec := FOUND;

  IF v_has_rec THEN
    v_shift_id := v_rec_old.shift_id;
    v_check_in := COALESCE(v_corr.requested_check_in_at, v_rec_old.check_in_at);
    v_check_out := COALESCE(v_corr.requested_check_out_at, v_rec_old.check_out_at);
  ELSE
    SELECT shift_id INTO v_shift_id FROM public.staff_profiles WHERE id = v_corr.staff_id;
    v_check_in := v_corr.requested_check_in_at;
    v_check_out := v_corr.requested_check_out_at;
  END IF;

  IF v_check_out IS NOT NULL AND v_check_in IS NOT NULL AND v_check_out < v_check_in THEN
    RAISE EXCEPTION 'Check-out time cannot be earlier than check-in time';
  END IF;

  SELECT * INTO v_metrics
  FROM public.compute_attendance_metrics(v_shift_id, v_corr.target_date, v_check_in, v_check_out, v_tz);

  IF v_has_rec THEN
    UPDATE public.attendance_records
    SET check_in_at = v_check_in,
        check_out_at = v_check_out,
        status = v_metrics.status,
        late_minutes = v_metrics.late_minutes,
        work_minutes = v_metrics.work_minutes,
        needs_review = false,
        source = 'manual_correction'
    WHERE id = v_rec_old.id
    RETURNING * INTO v_rec_new;
  ELSE
    INSERT INTO public.attendance_records (
      staff_id,
      attendance_date,
      shift_id,
      check_in_at,
      check_out_at,
      status,
      late_minutes,
      work_minutes,
      needs_review,
      source,
      notes
    ) VALUES (
      v_corr.staff_id,
      v_corr.target_date,
      v_shift_id,
      v_check_in,
      v_check_out,
      v_metrics.status,
      v_metrics.late_minutes,
      v_metrics.work_minutes,
      false,
      'manual_correction',
      v_reason
    )
    RETURNING * INTO v_rec_new;
  END IF;

  -- Link correction record if it was missing
  IF v_corr_new.attendance_record_id IS NULL THEN
    UPDATE public.attendance_corrections
    SET attendance_record_id = v_rec_new.id
    WHERE id = v_corr_new.id
    RETURNING * INTO v_corr_new;
  END IF;

  INSERT INTO public.attendance_audit_logs (
    attendance_record_id,
    staff_id,
    target_date,
    correction_id,
    actor_id,
    action,
    old_values,
    new_values,
    reason
  ) VALUES (
    v_rec_new.id,
    v_rec_new.staff_id,
    v_rec_new.attendance_date,
    v_corr_new.id,
    p_actor_id,
    'correction_approved',
    CASE WHEN v_has_rec THEN to_jsonb(v_rec_old) ELSE NULL END,
    to_jsonb(v_rec_new),
    v_reason
  );

  RETURN v_corr_new;
END;
$$;

REVOKE ALL ON FUNCTION public.review_attendance_correction(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_attendance_correction(uuid, uuid, text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- Atomic RPC 3: Direct Manual Attendance Edit + Audit Log in one transaction
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_manual_attendance_edit(
  p_staff_id uuid,
  p_target_date date,
  p_actor_id uuid,
  p_check_in_at timestamptz,
  p_check_out_at timestamptz,
  p_status_override text,
  p_reason text
)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_rec_old public.attendance_records%ROWTYPE;
  v_rec_new public.attendance_records%ROWTYPE;
  v_has_rec boolean := false;
  v_shift_id uuid;
  v_tz text;
  v_metrics record;
  v_final_status text;
  v_clean_reason text;
BEGIN
  v_clean_reason := trim(COALESCE(p_reason, ''));
  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'A reason (at least 3 characters) is required for manual attendance edits';
  END IF;

  IF p_check_out_at IS NOT NULL AND p_check_in_at IS NOT NULL AND p_check_out_at < p_check_in_at THEN
    RAISE EXCEPTION 'Check-out time cannot be earlier than check-in time';
  END IF;

  IF p_status_override IS NOT NULL AND p_status_override NOT IN (
    'present', 'late', 'half_day', 'absent', 'on_leave', 'holiday', 'weekend', 'missing_checkout'
  ) THEN
    RAISE EXCEPTION 'Invalid status override: %', p_status_override;
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.role <> 'admin' OR NOT v_actor.is_active OR v_actor.must_change_password THEN
    RAISE EXCEPTION 'Actor must be an active admin with password changed';
  END IF;

  SELECT timezone INTO v_tz FROM public.campus_settings WHERE id = 1;
  v_tz := COALESCE(v_tz, 'Asia/Kolkata');

  SELECT * INTO v_rec_old
  FROM public.attendance_records
  WHERE staff_id = p_staff_id
    AND attendance_date = p_target_date
  FOR UPDATE;
  v_has_rec := FOUND;

  IF v_has_rec THEN
    v_shift_id := v_rec_old.shift_id;
  ELSE
    SELECT shift_id INTO v_shift_id FROM public.staff_profiles WHERE id = p_staff_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Staff profile not found';
    END IF;
  END IF;

  SELECT * INTO v_metrics
  FROM public.compute_attendance_metrics(v_shift_id, p_target_date, p_check_in_at, p_check_out_at, v_tz);

  v_final_status := COALESCE(p_status_override, v_metrics.status);

  IF v_has_rec THEN
    UPDATE public.attendance_records
    SET check_in_at = p_check_in_at,
        check_out_at = p_check_out_at,
        status = v_final_status,
        late_minutes = v_metrics.late_minutes,
        work_minutes = v_metrics.work_minutes,
        needs_review = (v_final_status = 'missing_checkout'),
        source = 'manual_correction',
        notes = v_clean_reason
    WHERE id = v_rec_old.id
    RETURNING * INTO v_rec_new;
  ELSE
    INSERT INTO public.attendance_records (
      staff_id,
      attendance_date,
      shift_id,
      check_in_at,
      check_out_at,
      status,
      late_minutes,
      work_minutes,
      needs_review,
      source,
      notes
    ) VALUES (
      p_staff_id,
      p_target_date,
      v_shift_id,
      p_check_in_at,
      p_check_out_at,
      v_final_status,
      v_metrics.late_minutes,
      v_metrics.work_minutes,
      (v_final_status = 'missing_checkout'),
      'manual_correction',
      v_clean_reason
    )
    RETURNING * INTO v_rec_new;
  END IF;

  INSERT INTO public.attendance_audit_logs (
    attendance_record_id,
    staff_id,
    target_date,
    actor_id,
    action,
    old_values,
    new_values,
    reason
  ) VALUES (
    v_rec_new.id,
    v_rec_new.staff_id,
    v_rec_new.attendance_date,
    p_actor_id,
    CASE WHEN v_has_rec THEN 'manual_update' ELSE 'manual_create' END,
    CASE WHEN v_has_rec THEN to_jsonb(v_rec_old) ELSE NULL END,
    to_jsonb(v_rec_new),
    v_clean_reason
  );

  RETURN v_rec_new;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_manual_attendance_edit(uuid, date, uuid, timestamptz, timestamptz, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_manual_attendance_edit(uuid, date, uuid, timestamptz, timestamptz, text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- Initial safe defaults (zero personal data)
-- ----------------------------------------------------------------------------
INSERT INTO public.shifts (
  name,
  start_time,
  end_time,
  grace_minutes,
  late_half_day_after_minutes,
  half_day_threshold_minutes,
  full_day_threshold_minutes,
  working_days,
  is_active
) VALUES (
  'General Shift (9:00 AM - 5:00 PM)',
  '09:00:00',
  '17:00:00',
  15,
  90,
  240,
  420,
  ARRAY[1,2,3,4,5,6]::smallint[],
  true
)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.campus_settings (
  id,
  college_name,
  timezone,
  campus_lat,
  campus_lng,
  campus_radius_meters,
  max_gps_accuracy_meters,
  qr_rotation_seconds,
  qr_grace_seconds,
  min_checkout_gap_minutes,
  default_shift_id
)
SELECT
  1,
  'Smart College Campus',
  'Asia/Kolkata',
  19.0760,
  72.8777,
  150,
  100,
  30,
  10,
  5,
  s.id
FROM public.shifts s
WHERE s.name = 'General Shift (9:00 AM - 5:00 PM)'
ON CONFLICT (id) DO NOTHING;
