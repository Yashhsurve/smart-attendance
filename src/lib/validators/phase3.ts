import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const createLeaveSchema = z
  .object({
    leave_type: z.enum(["casual", "sick", "earned", "duty", "unpaid", "other"]),
    start_date: z.string().regex(dateRegex, "Pick a valid start date"),
    end_date: z.string().regex(dateRegex, "Pick a valid end date"),
    is_half_day: z.boolean().default(false),
    reason: z.string().trim().min(3, "Please provide a short reason").max(400),
  })
  .refine((d) => d.end_date >= d.start_date, {
    message: "End date cannot be earlier than start date",
    path: ["end_date"],
  })
  .refine((d) => !d.is_half_day || d.start_date === d.end_date, {
    message: "Half-day leave must be for a single date",
    path: ["end_date"],
  });

export const createCorrectionSchema = z
  .object({
    target_date: z.string().regex(dateRegex, "Pick a valid date"),
    requested_check_in: z
      .string()
      .regex(timeRegex, "Use valid time (HH:MM)")
      .optional()
      .or(z.literal("")),
    requested_check_out: z
      .string()
      .regex(timeRegex, "Use valid time (HH:MM)")
      .optional()
      .or(z.literal("")),
    reason: z.string().trim().min(3, "Please explain what needs correcting").max(400),
  })
  .refine((d) => Boolean(d.requested_check_in || d.requested_check_out), {
    message: "Enter at least a requested check-in or check-out time",
    path: ["requested_check_in"],
  })
  .refine(
    (d) =>
      !d.requested_check_in ||
      !d.requested_check_out ||
      d.requested_check_out >= d.requested_check_in,
    {
      message: "Check-out time cannot be earlier than check-in time",
      path: ["requested_check_out"],
    }
  );

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  review_comment: z.string().trim().max(300).optional().nullable(),
});

export const reviewCorrectionRequestSchema = reviewDecisionSchema.extend({
  correction_id: z.string().uuid("Invalid correction ID"),
});

export const manualAttendanceEditSchema = z
  .object({
    staff_id: z.string().uuid("Select a staff member"),
    target_date: z.string().regex(dateRegex, "Pick a valid date"),
    check_in_time: z
      .string()
      .regex(timeRegex, "Use valid time (HH:MM)")
      .optional()
      .or(z.literal("")),
    check_out_time: z
      .string()
      .regex(timeRegex, "Use valid time (HH:MM)")
      .optional()
      .or(z.literal("")),
    status_override: z
      .enum([
        "auto",
        "present",
        "late",
        "half_day",
        "absent",
        "on_leave",
        "holiday",
        "weekend",
        "missing_checkout",
      ])
      .default("auto"),
    reason: z
      .string()
      .trim()
      .min(3, "A reason (min 3 characters) is required for audit logging")
      .max(400),
  })
  .refine(
    (d) => !d.check_in_time || !d.check_out_time || d.check_out_time >= d.check_in_time,
    {
      message: "Check-out time cannot be earlier than check-in time",
      path: ["check_out_time"],
    }
  );
