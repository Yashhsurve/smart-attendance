export type UserRole = "admin" | "staff" | "kiosk" | "student";

export type AppointmentType = "permanent" | "temporary" | "visiting" | "contract";
export type GenderType = "male" | "female" | "other" | "prefer_not_to_say";
export type HolidayType = "public" | "college" | "restricted";
export type KioskLocationType = "campus_gate" | "department" | "classroom";

export type AttendanceStatus =
  | "present"
  | "late"
  | "half_day"
  | "absent"
  | "on_leave"
  | "holiday"
  | "weekend"
  | "missing_checkout";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_path: string | null;
  must_change_password: boolean;
  is_active: boolean;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Shift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
  late_half_day_after_minutes: number;
  half_day_threshold_minutes: number;
  full_day_threshold_minutes: number;
  working_days: number[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CampusSettings {
  id: number;
  college_name: string;
  timezone: string;
  campus_lat: number;
  campus_lng: number;
  campus_radius_meters: number;
  max_gps_accuracy_meters: number;
  qr_rotation_seconds: number;
  qr_grace_seconds: number;
  min_checkout_gap_minutes: number;
  default_shift_id: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface Holiday {
  id: string;
  holiday_date: string;
  name: string;
  holiday_type: HolidayType;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface StaffDevice {
  id: string;
  staff_id: string;
  device_label: string | null;
  user_agent: string | null;
  is_active: boolean;
  registered_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
  revoke_reason: string | null;
}

export interface StaffListItem {
  id: string;
  employee_code: string;
  department_id: string;
  shift_id: string;
  designation: string;
  appointment_type: AppointmentType;
  gender: GenderType | null;
  phone: string | null;
  address: string | null;
  joined_on: string;
  left_on: string | null;
  profile: Profile;
  department: Pick<Department, "id" | "code" | "name"> | null;
  shift: Pick<Shift, "id" | "name" | "start_time" | "end_time"> | null;
  active_device: Pick<StaffDevice, "id" | "device_label" | "registered_at" | "last_used_at"> | null;
  avatar_url: string | null;
}

export interface KioskListItem {
  id: string;
  kiosk_code: string;
  name: string;
  location_type: KioskLocationType;
  department_id: string | null;
  override_lat: number | null;
  override_lng: number | null;
  override_radius_meters: number | null;
  is_active: boolean;
  last_heartbeat_at: string | null;
  created_at: string;
  updated_at: string;
  profile: Pick<Profile, "id" | "email" | "full_name" | "is_active" | "must_change_password">;
  department: Pick<Department, "id" | "code" | "name"> | null;
}
