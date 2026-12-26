import { requirePageRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AuditLogsView, type AuditLogItem } from "@/components/admin/audit-logs-view";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  await requirePageRole(["admin"]);
  const admin = createAdminClient();

  const { data } = await admin
    .from("attendance_audit_logs")
    .select(
      `
      id, action, target_date, reason, old_values, new_values, created_at,
      actor:profiles!attendance_audit_logs_actor_id_fkey (full_name),
      staff:staff_profiles!inner (
        employee_code,
        profile:profiles!inner (full_name)
      )
    `
    )
    .order("created_at", { ascending: false })
    .limit(200);

  const initialLogs: AuditLogItem[] = (data ?? []).map((row) => {
    const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
    const staff = Array.isArray(row.staff) ? row.staff[0] : row.staff;
    const staffProfile = staff?.profile
      ? Array.isArray(staff.profile)
        ? staff.profile[0]
        : staff.profile
      : null;

    return {
      id: row.id,
      action: row.action,
      target_date: row.target_date,
      reason: row.reason,
      old_values: (row.old_values as Record<string, unknown> | null) ?? null,
      new_values: (row.new_values as Record<string, unknown>) ?? {},
      created_at: row.created_at,
      actor_name: actor?.full_name ?? "Admin",
      staff_name: staffProfile?.full_name ?? "Unknown",
      employee_code: staff?.employee_code ?? "—",
    };
  });

  return <AuditLogsView initialLogs={initialLogs} />;
}
