import { requirePageRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayISTDateString } from "@/lib/time";
import {
  CorrectionsManager,
  type CorrectionItem,
  type NeedsReviewItem,
  type StaffOption,
} from "@/components/admin/corrections-manager";
import type { AttendanceStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminCorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePageRole(["admin"]);
  const params = await searchParams;
  const admin = createAdminClient();
  const today = todayISTDateString();

  const [{ data: corrRows }, { data: reviewRows }, { data: staffRows }] =
    await Promise.all([
      admin
        .from("attendance_corrections")
        .select(
          `
          id, staff_id, target_date, requested_check_in_at, requested_check_out_at,
          reason, status, review_comment, created_at,
          staff:staff_profiles!inner (
            employee_code,
            profile:profiles!inner (full_name),
            department:departments (name)
          )
        `
        )
        .order("created_at", { ascending: false })
        .limit(200),
      admin
        .from("attendance_records")
        .select(
          `
          id, staff_id, attendance_date, check_in_at, check_out_at,
          work_minutes, status, needs_review,
          staff:staff_profiles!inner (
            employee_code,
            profile:profiles!inner (full_name),
            department:departments (name)
          )
        `
        )
        .or(
          `needs_review.eq.true,and(check_in_at.not.is.null,check_out_at.is.null,attendance_date.lt.${today})`
        )
        .order("attendance_date", { ascending: false })
        .limit(200),
      admin
        .from("staff_profiles")
        .select("id, employee_code, profile:profiles!inner(full_name)")
        .order("employee_code", { ascending: true }),
    ]);

  const initialCorrections: CorrectionItem[] = (corrRows ?? []).map((row) => {
    const staff = Array.isArray(row.staff) ? row.staff[0] : row.staff;
    const profile = staff?.profile
      ? Array.isArray(staff.profile)
        ? staff.profile[0]
        : staff.profile
      : null;
    const dept = staff?.department
      ? Array.isArray(staff.department)
        ? staff.department[0]
        : staff.department
      : null;
    return {
      id: row.id,
      staff_id: row.staff_id,
      target_date: row.target_date,
      requested_check_in_at: row.requested_check_in_at,
      requested_check_out_at: row.requested_check_out_at,
      reason: row.reason,
      status: row.status,
      review_comment: row.review_comment,
      created_at: row.created_at,
      staff_name: profile?.full_name ?? "Unknown",
      employee_code: staff?.employee_code ?? "—",
      department_name: dept?.name ?? "—",
    };
  });

  const initialNeedsReview: NeedsReviewItem[] = (reviewRows ?? []).map((row) => {
    const staff = Array.isArray(row.staff) ? row.staff[0] : row.staff;
    const profile = staff?.profile
      ? Array.isArray(staff.profile)
        ? staff.profile[0]
        : staff.profile
      : null;
    const dept = staff?.department
      ? Array.isArray(staff.department)
        ? staff.department[0]
        : staff.department
      : null;
    const isMissingCheckout =
      Boolean(row.check_in_at && !row.check_out_at && row.attendance_date < today);

    return {
      id: row.id,
      staff_id: row.staff_id,
      attendance_date: row.attendance_date,
      check_in_at: row.check_in_at,
      check_out_at: row.check_out_at,
      work_minutes: row.work_minutes,
      display_status: isMissingCheckout
        ? "missing_checkout"
        : (row.status as AttendanceStatus),
      staff_name: profile?.full_name ?? "Unknown",
      employee_code: staff?.employee_code ?? "—",
      department_name: dept?.name ?? "—",
    };
  });

  const staffOptions: StaffOption[] = (staffRows ?? []).map((row) => {
    const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    return {
      id: row.id,
      code: row.employee_code,
      name: profile?.full_name ?? "Unknown",
    };
  });

  const initialTab =
    params.tab === "review"
      ? "review"
      : params.tab === "manual"
        ? "manual"
        : "requests";

  return (
    <CorrectionsManager
      initialTab={initialTab}
      initialCorrections={initialCorrections}
      initialNeedsReview={initialNeedsReview}
      staffOptions={staffOptions}
    />
  );
}
