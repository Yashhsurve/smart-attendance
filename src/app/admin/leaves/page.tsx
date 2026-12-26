import { requirePageRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { LeavesManager, type AdminLeaveRow } from "@/components/admin/leaves-manager";

export const dynamic = "force-dynamic";

export default async function AdminLeavesPage() {
  await requirePageRole(["admin"]);
  const admin = createAdminClient();

  const { data } = await admin
    .from("leave_requests")
    .select(
      `
      id, staff_id, leave_type, start_date, end_date, is_half_day, total_days,
      reason, status, review_comment, reviewed_at, created_at,
      staff:staff_profiles!inner (
        employee_code,
        profile:profiles!inner (full_name),
        department:departments (name)
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(200);

  const initialLeaves: AdminLeaveRow[] = (data ?? []).map((row) => {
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
      leave_type: row.leave_type,
      start_date: row.start_date,
      end_date: row.end_date,
      is_half_day: row.is_half_day,
      total_days: Number(row.total_days),
      reason: row.reason,
      status: row.status,
      review_comment: row.review_comment,
      reviewed_at: row.reviewed_at,
      created_at: row.created_at,
      staff_name: profile?.full_name ?? "Unknown",
      employee_code: staff?.employee_code ?? "—",
      department_name: dept?.name ?? "—",
    };
  });

  return <LeavesManager initialLeaves={initialLeaves} />;
}
