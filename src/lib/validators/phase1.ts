import { z } from "zod";

const timeHHMMSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/, "Use HH:MM format (e.g., 09:00)");

export const normalizeTimeToDB = (value: string) =>
  value.length === 5 ? `${value}:00` : value;

export const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long")
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/\d/, "Include at least one number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const departmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required")
    .max(20, "Max 20 characters")
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Name is required").max(120, "Max 120 characters"),
  is_active: z.boolean().optional().default(true),
});

export const shiftSchema = z
  .object({
    name: z.string().trim().min(2, "Shift name is required").max(100),
    start_time: timeHHMMSchema.transform(normalizeTimeToDB),
    end_time: timeHHMMSchema.transform(normalizeTimeToDB),
    grace_minutes: z.coerce.number().int().min(0).max(180),
    late_half_day_after_minutes: z.coerce.number().int().min(0).max(480),
    half_day_threshold_minutes: z.coerce.number().int().min(30).max(720),
    full_day_threshold_minutes: z.coerce.number().int().min(60).max(960),
    working_days: z
      .array(z.coerce.number().int().min(1).max(7))
      .min(1, "Pick at least one working day"),
    is_active: z.boolean().optional().default(true),
  })
  .refine((d) => d.full_day_threshold_minutes >= d.half_day_threshold_minutes, {
    message: "Full-day threshold must be >= half-day review threshold",
    path: ["full_day_threshold_minutes"],
  })
  .refine((d) => d.late_half_day_after_minutes >= d.grace_minutes, {
    message: "Late half-day limit must be >= grace minutes",
    path: ["late_half_day_after_minutes"],
  });

export const holidaySchema = z.object({
  holiday_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date (YYYY-MM-DD)"),
  name: z.string().trim().min(2, "Holiday name is required").max(120),
  holiday_type: z.enum(["public", "college", "restricted"]),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const campusSettingsSchema = z.object({
  college_name: z.string().trim().min(2, "College name is required").max(150),
  timezone: z.string().trim().min(2).default("Asia/Kolkata"),
  campus_lat: z.coerce.number().min(-90).max(90),
  campus_lng: z.coerce.number().min(-180).max(180),
  campus_radius_meters: z.coerce.number().int().min(10).max(5000),
  max_gps_accuracy_meters: z.coerce.number().int().min(10).max(1000),
  qr_rotation_seconds: z.coerce.number().int().min(10).max(300),
  qr_grace_seconds: z.coerce.number().int().min(0).max(60),
  min_checkout_gap_minutes: z.coerce.number().int().min(1).max(180),
  default_shift_id: z.string().uuid().nullable().optional(),
});

export const createStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Enter a valid email").toLowerCase(),
  temporary_password: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(128),
  employee_code: z
    .string()
    .trim()
    .min(2, "Employee code is required")
    .max(40)
    .transform((v) => v.toUpperCase()),
  department_id: z.string().uuid("Select a department"),
  shift_id: z.string().uuid("Select a shift"),
  designation: z.string().trim().min(2, "Designation is required").max(100),
  appointment_type: z.enum(["permanent", "temporary", "visiting", "contract"]),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"]).nullable().optional(),
  phone: z.string().trim().max(25).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  joined_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid joining date")
    .optional(),
});

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  employee_code: z
    .string()
    .trim()
    .min(2, "Employee code is required")
    .max(40)
    .transform((v) => v.toUpperCase()),
  department_id: z.string().uuid("Select a department"),
  shift_id: z.string().uuid("Select a shift"),
  designation: z.string().trim().min(2, "Designation is required").max(100),
  appointment_type: z.enum(["permanent", "temporary", "visiting", "contract"]),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"]).nullable().optional(),
  phone: z.string().trim().max(25).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  joined_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  left_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const resetDeviceSchema = z.object({
  reason: z.string().trim().min(2, "Please provide a brief reason").max(200),
});

export const createKioskSchema = z.object({
  name: z.string().trim().min(2, "Kiosk name is required").max(120),
  kiosk_code: z
    .string()
    .trim()
    .min(2, "Kiosk code is required")
    .max(40)
    .transform((v) => v.toUpperCase()),
  email: z.string().trim().email("Enter a valid login email").toLowerCase(),
  temporary_password: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(128),
  location_type: z.enum(["campus_gate", "department", "classroom"]).default("campus_gate"),
  department_id: z.string().uuid().nullable().optional(),
  override_lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  override_lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  override_radius_meters: z.coerce.number().int().min(10).max(5000).nullable().optional(),
});

export const updateKioskSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kiosk_code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase()),
  location_type: z.enum(["campus_gate", "department", "classroom"]),
  department_id: z.string().uuid().nullable().optional(),
  override_lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  override_lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  override_radius_meters: z.coerce.number().int().min(10).max(5000).nullable().optional(),
  is_active: z.boolean().optional(),
});
