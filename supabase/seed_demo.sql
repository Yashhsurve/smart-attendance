-- ============================================================================
-- seed_demo.sql  (OPTIONAL — 100% FAKE PORTFOLIO DEMO DATA)
--
-- SAFETY GUARANTEES:
-- 1. Does NOT modify or delete ANY of your existing accounts, campus_settings,
--    departments, shifts, holidays, or attendance records.
-- 2. Every demo row uses deterministic UUID prefix: 00000000-d000-4000-8000-...
--    Every demo email ends in @demo.smartcollege.test
--    Every demo code starts with DEMO-
-- 3. 100% idempotent (safe to run more than once via ON CONFLICT DO NOTHING).
-- 4. Remove ALL demo data cleanly anytime using: supabase/remove_demo_data.sql
--
-- Run in Supabase Dashboard -> SQL Editor (AFTER 0001, 0002, 0003).
-- ============================================================================

BEGIN;

-- 1. Demo Departments (4 fake departments)
INSERT INTO public.departments (id, code, name, is_active) VALUES
  ('00000000-d000-4000-8000-000000000101', 'DEMO-CO', 'Demo Computer Engineering', true),
  ('00000000-d000-4000-8000-000000000102', 'DEMO-IT', 'Demo Information Technology', true),
  ('00000000-d000-4000-8000-000000000103', 'DEMO-ME', 'Demo Mechanical Engineering', true),
  ('00000000-d000-4000-8000-000000000104', 'DEMO-EE', 'Demo Electrical Engineering', true)
ON CONFLICT (id) DO NOTHING;

-- 2. Demo Shift (does NOT touch your existing General Shift)
INSERT INTO public.shifts (
  id, name, start_time, end_time, grace_minutes,
  late_half_day_after_minutes, half_day_threshold_minutes,
  full_day_threshold_minutes, working_days, is_active
) VALUES (
  '00000000-d000-4000-8000-000000000201',
  'DEMO General Shift (9:00 AM - 5:00 PM)',
  '09:00:00', '17:00:00', 15, 90, 240, 420,
  ARRAY[1,2,3,4,5,6]::smallint[], true
)
ON CONFLICT (id) DO NOTHING;

-- 3. Demo Holiday (10 days ago, skipped if that date already has a holiday)
INSERT INTO public.holidays (id, holiday_date, name, holiday_type, notes)
VALUES (
  '00000000-d000-4000-8000-000000000301',
  ((now() AT TIME ZONE 'Asia/Kolkata')::date - 10),
  'DEMO - College Foundation Day',
  'college',
  'Fake demo holiday added by seed_demo.sql'
)
ON CONFLICT DO NOTHING;

-- 4. Demo Auth Users + Profiles + Staff Profiles (12 fake staff + 1 fake admin actor)
--    Passwords are randomized per row and NOT meant for real login.
DO $$
DECLARE
  v_pgcrypto_schema text;
  v_dummy_hash text;
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_rec record;
BEGIN
  SELECT n.nspname INTO v_pgcrypto_schema
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pgcrypto';

  IF v_pgcrypto_schema IS NOT NULL THEN
    EXECUTE format(
      'SELECT %I.crypt(%L, %I.gen_salt(%L))',
      v_pgcrypto_schema,
      'DemoLocked!NeverUse' || gen_random_uuid()::text,
      v_pgcrypto_schema,
      'bf'
    ) INTO v_dummy_hash;
  ELSE
    v_dummy_hash := '$2a$10$DEMODEMODEMODEMODEMODuDEMODEMODEMODEMODEMODEMODEMODEMO';
  END IF;

  -- Demo actor admin (inactive login, strictly used to attribute sample audit logs)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) VALUES (
    '00000000-d000-4000-8000-000000001000',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'demo-admin@demo.smartcollege.test', v_dummy_hash, now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Demo Admin (Fake)"}'::jsonb,
    now(), now()
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, email, full_name, role, must_change_password, is_active, deactivated_at)
  VALUES (
    '00000000-d000-4000-8000-000000001000',
    'demo-admin@demo.smartcollege.test',
    'Demo Admin (Fake)', 'admin', false, false, now()
  ) ON CONFLICT (id) DO NOTHING;

  -- 12 Fake Staff Members across 4 Demo Departments
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('00000000-d000-4000-8000-000000001001'::uuid, 'demo.aarav@demo.smartcollege.test',   'Demo - Aarav Mehta',     'DEMO-001', '00000000-d000-4000-8000-000000000101'::uuid, 'HOD',           'permanent', 'male',   '9000000001'),
      ('00000000-d000-4000-8000-000000001002'::uuid, 'demo.ananya@demo.smartcollege.test',  'Demo - Ananya Joshi',    'DEMO-002', '00000000-d000-4000-8000-000000000101'::uuid, 'Professor',     'permanent', 'female', '9000000002'),
      ('00000000-d000-4000-8000-000000001003'::uuid, 'demo.rohan@demo.smartcollege.test',   'Demo - Rohan Kulkarni',  'DEMO-003', '00000000-d000-4000-8000-000000000101'::uuid, 'Lecturer',      'temporary', 'male',   '9000000003'),
      ('00000000-d000-4000-8000-000000001004'::uuid, 'demo.priya@demo.smartcollege.test',   'Demo - Priya Nair',      'DEMO-004', '00000000-d000-4000-8000-000000000102'::uuid, 'HOD',           'permanent', 'female', '9000000004'),
      ('00000000-d000-4000-8000-000000001005'::uuid, 'demo.vikram@demo.smartcollege.test',  'Demo - Vikram Desai',    'DEMO-005', '00000000-d000-4000-8000-000000000102'::uuid, 'Lecturer',      'permanent', 'male',   '9000000005'),
      ('00000000-d000-4000-8000-000000001006'::uuid, 'demo.sneha@demo.smartcollege.test',   'Demo - Sneha Patil',     'DEMO-006', '00000000-d000-4000-8000-000000000102'::uuid, 'Lab Assistant', 'contract',  'female', '9000000006'),
      ('00000000-d000-4000-8000-000000001007'::uuid, 'demo.kabir@demo.smartcollege.test',   'Demo - Kabir Sawant',    'DEMO-007', '00000000-d000-4000-8000-000000000103'::uuid, 'HOD',           'permanent', 'male',   '9000000007'),
      ('00000000-d000-4000-8000-000000001008'::uuid, 'demo.meera@demo.smartcollege.test',   'Demo - Meera Shinde',    'DEMO-008', '00000000-d000-4000-8000-000000000103'::uuid, 'Professor',     'permanent', 'female', '9000000008'),
      ('00000000-d000-4000-8000-000000001009'::uuid, 'demo.arjun@demo.smartcollege.test',   'Demo - Arjun Rao',       'DEMO-009', '00000000-d000-4000-8000-000000000103'::uuid, 'Lecturer',      'visiting',  'male',   '9000000009'),
      ('00000000-d000-4000-8000-000000001010'::uuid, 'demo.kavya@demo.smartcollege.test',   'Demo - Kavya Iyer',      'DEMO-010', '00000000-d000-4000-8000-000000000104'::uuid, 'HOD',           'permanent', 'female', '9000000010'),
      ('00000000-d000-4000-8000-000000001011'::uuid, 'demo.siddharth@demo.smartcollege.test','Demo - Siddharth More', 'DEMO-011', '00000000-d000-4000-8000-000000000104'::uuid, 'Lecturer',      'permanent', 'male',   '9000000011'),
      ('00000000-d000-4000-8000-000000001012'::uuid, 'demo.tanvi@demo.smartcollege.test',   'Demo - Tanvi Gokhale',   'DEMO-012', '00000000-d000-4000-8000-000000000104'::uuid, 'Lab Assistant', 'temporary', 'female', '9000000012')
    ) AS t(uid, email, full_name, code, dept_id, desig, appt, gender, phone)
  LOOP
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      v_rec.uid,
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      v_rec.email, v_dummy_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_rec.full_name, 'demo', true),
      now(), now()
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.profiles (id, email, full_name, role, must_change_password, is_active)
    VALUES (v_rec.uid, v_rec.email, v_rec.full_name, 'staff', false, true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.staff_profiles (
      id, employee_code, department_id, shift_id, designation,
      appointment_type, gender, phone, address, joined_on
    ) VALUES (
      v_rec.uid, v_rec.code, v_rec.dept_id,
      '00000000-d000-4000-8000-000000000201',
      v_rec.desig, v_rec.appt, v_rec.gender, v_rec.phone,
      'Demo Campus Quarters (Fake Address)',
      v_today - 90
    ) ON CONFLICT (id) DO NOTHING;
  END LOOP;
END $$;

-- 5. Demo Attendance Records across the last 30 days (varied & realistic!)
--    Includes: present, frequent latecomers, half_day, <4h short shift (needs_review),
--    and 2 past-day missing_checkout records (needs_review).
DO $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_day date;
  v_i int;
  v_staff_num int;
  v_staff_id uuid;
  v_seed int;
  v_in timestamptz;
  v_out timestamptz;
  v_status text;
  v_late int;
  v_work int;
  v_review boolean;
BEGIN
  FOR v_i IN 0..29 LOOP
    v_day := v_today - v_i;
    -- Skip Sundays (ISO 7) and demo holiday
    IF extract(isodow FROM v_day)::int = 7 THEN CONTINUE; END IF;
    IF EXISTS (SELECT 1 FROM public.holidays WHERE holiday_date = v_day) THEN CONTINUE; END IF;

    FOR v_staff_num IN 1..12 LOOP
      v_staff_id := ('00000000-d000-4000-8000-' || lpad((1000 + v_staff_num)::text, 12, '0'))::uuid;
      v_seed := (v_i * 31 + v_staff_num * 17) % 100;
      v_review := false;
      v_late := 0;
      v_work := NULL;

      -- Deliberately make DEMO-003, DEMO-005, DEMO-009 frequent late arrivals for analytics chart!
      IF v_staff_num IN (3, 5, 9) AND v_seed < 52 AND v_i > 0 THEN
        v_late := 20 + (v_seed % 45);
        v_in := ((v_day::timestamp + time '09:00:00') AT TIME ZONE 'Asia/Kolkata') + (v_late || ' minutes')::interval;
        v_out := ((v_day::timestamp + time '17:15:00') AT TIME ZONE 'Asia/Kolkata');
        v_work := floor(extract(epoch FROM (v_out - v_in)) / 60)::int;
        v_status := 'late';
      -- Two explicit missing check-out rows for Admin Needs Review queue
      ELSIF (v_i = 2 AND v_staff_num = 6) OR (v_i = 4 AND v_staff_num = 11) THEN
        v_in := ((v_day::timestamp + time '09:06:00') AT TIME ZONE 'Asia/Kolkata');
        v_out := NULL;
        v_status := 'missing_checkout';
        v_review := true;
      -- One explicit short shift (< 4h) flagged for Admin review
      ELSIF (v_i = 3 AND v_staff_num = 8) THEN
        v_in := ((v_day::timestamp + time '09:05:00') AT TIME ZONE 'Asia/Kolkata');
        v_out := ((v_day::timestamp + time '12:15:00') AT TIME ZONE 'Asia/Kolkata');
        v_work := 190;
        v_status := 'half_day';
        v_review := true;
      -- Regular half-day (between 4h and 7h)
      ELSIF v_seed BETWEEN 82 AND 89 AND v_i > 0 THEN
        v_in := ((v_day::timestamp + time '09:10:00') AT TIME ZONE 'Asia/Kolkata');
        v_out := ((v_day::timestamp + time '14:40:00') AT TIME ZONE 'Asia/Kolkata');
        v_work := 330;
        v_status := 'half_day';
      -- Leave a few absent days (no row inserted -> computed automatically as absent!)
      ELSIF v_seed >= 90 THEN
        CONTINUE;
      -- Regular late arrival
      ELSIF v_seed BETWEEN 70 AND 81 THEN
        v_late := 18 + (v_seed % 30);
        v_in := ((v_day::timestamp + time '09:00:00') AT TIME ZONE 'Asia/Kolkata') + (v_late || ' minutes')::interval;
        v_out := CASE WHEN v_i = 0 THEN NULL ELSE ((v_day::timestamp + time '17:12:00') AT TIME ZONE 'Asia/Kolkata') END;
        v_work := CASE WHEN v_out IS NULL THEN NULL ELSE floor(extract(epoch FROM (v_out - v_in)) / 60)::int END;
        v_status := 'late';
      -- On-time present
      ELSE
        v_in := ((v_day::timestamp + time '08:55:00') AT TIME ZONE 'Asia/Kolkata') + ((v_seed % 18) || ' minutes')::interval;
        v_out := CASE WHEN v_i = 0 THEN NULL ELSE ((v_day::timestamp + time '17:05:00') AT TIME ZONE 'Asia/Kolkata') + ((v_seed % 25) || ' minutes')::interval END;
        v_work := CASE WHEN v_out IS NULL THEN NULL ELSE floor(extract(epoch FROM (v_out - v_in)) / 60)::int END;
        v_status := 'present';
      END IF;

      INSERT INTO public.attendance_records (
        staff_id, attendance_date, shift_id, check_in_at, check_out_at,
        check_in_distance_m, check_out_distance_m,
        status, needs_review, late_minutes, work_minutes, source, notes
      ) VALUES (
        v_staff_id, v_day, '00000000-d000-4000-8000-000000000201',
        v_in, v_out,
        15 + (v_seed % 60),
        CASE WHEN v_out IS NULL THEN NULL ELSE 12 + (v_seed % 50) END,
        v_status, v_review, v_late, v_work, 'qr',
        'DEMO DATA'
      )
      ON CONFLICT (staff_id, attendance_date) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- 6. Demo Leave Requests (pending + approved + rejected)
INSERT INTO public.leave_requests (
  id, staff_id, leave_type, start_date, end_date, is_half_day, total_days,
  reason, status, reviewed_by, reviewed_at, review_comment
) VALUES
  (
    '00000000-d000-4000-8000-000000002001',
    '00000000-d000-4000-8000-000000001002',
    'casual',
    (now() AT TIME ZONE 'Asia/Kolkata')::date + 2,
    (now() AT TIME ZONE 'Asia/Kolkata')::date + 3,
    false, 2.0,
    'DEMO: Family function out of town',
    'pending', NULL, NULL, NULL
  ),
  (
    '00000000-d000-4000-8000-000000002002',
    '00000000-d000-4000-8000-000000001004',
    'sick',
    (now() AT TIME ZONE 'Asia/Kolkata')::date,
    (now() AT TIME ZONE 'Asia/Kolkata')::date,
    false, 1.0,
    'DEMO: Fever and rest advised',
    'approved', '00000000-d000-4000-8000-000000001000', now() - interval '1 hour',
    'DEMO: Get well soon'
  ),
  (
    '00000000-d000-4000-8000-000000002003',
    '00000000-d000-4000-8000-000000001012',
    'casual',
    (now() AT TIME ZONE 'Asia/Kolkata')::date + 1,
    (now() AT TIME ZONE 'Asia/Kolkata')::date + 1,
    true, 0.5,
    'DEMO: Morning clinic appointment',
    'pending', NULL, NULL, NULL
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Demo Correction Request (pending)
INSERT INTO public.attendance_corrections (
  id, staff_id, target_date, requested_check_in_at, requested_check_out_at, reason, status
) VALUES (
  '00000000-d000-4000-8000-000000003001',
  '00000000-d000-4000-8000-000000001006',
  (now() AT TIME ZONE 'Asia/Kolkata')::date - 2,
  (((now() AT TIME ZONE 'Asia/Kolkata')::date - 2)::timestamp + time '09:06:00') AT TIME ZONE 'Asia/Kolkata',
  (((now() AT TIME ZONE 'Asia/Kolkata')::date - 2)::timestamp + time '17:08:00') AT TIME ZONE 'Asia/Kolkata',
  'DEMO: Phone battery died before scanning check-out',
  'pending'
)
ON CONFLICT (id) DO NOTHING;

-- 8. Demo Scan Events (mix of ok + rejected for Recent Activity widget)
INSERT INTO public.attendance_scan_events (
  id, staff_id, action, outcome, distance_m, scanned_at
) VALUES
  ('00000000-d000-4000-8000-000000004001', '00000000-d000-4000-8000-000000001001', 'check_in', 'ok', 28, now() - interval '35 minutes'),
  ('00000000-d000-4000-8000-000000004002', '00000000-d000-4000-8000-000000001003', 'check_in', 'ok', 42, now() - interval '25 minutes'),
  ('00000000-d000-4000-8000-000000004003', '00000000-d000-4000-8000-000000001005', 'rejected', 'outside_radius', 385, now() - interval '18 minutes'),
  ('00000000-d000-4000-8000-000000004004', '00000000-d000-4000-8000-000000001007', 'rejected', 'duplicate_scan', 19, now() - interval '10 minutes')
ON CONFLICT (id) DO NOTHING;

-- 9. Demo Audit Log (strictly referencing demo leave approval)
INSERT INTO public.attendance_audit_logs (
  id, attendance_record_id, staff_id, target_date, leave_id, actor_id,
  action, old_values, new_values, reason, created_at
) VALUES (
  '00000000-d000-4000-8000-000000005001',
  NULL,
  '00000000-d000-4000-8000-000000001004',
  (now() AT TIME ZONE 'Asia/Kolkata')::date,
  '00000000-d000-4000-8000-000000002002',
  '00000000-d000-4000-8000-000000001000',
  'leave_approved',
  '{"status":"pending"}'::jsonb,
  '{"status":"approved","review_comment":"DEMO: Get well soon"}'::jsonb,
  'DEMO: Approved sick leave sample entry',
  now() - interval '1 hour'
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
