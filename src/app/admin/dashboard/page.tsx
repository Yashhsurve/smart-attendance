import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDashboardAnalytics } from "@/lib/analytics";
import { AnalyticsDashboard, type ShiftOverview } from "@/components/admin/analytics-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  await requirePageRole(["admin"]);
  const supabase = await createClient();

  const [analytics, { data: settings }] = await Promise.all([
    getDashboardAnalytics(),
    supabase.from("campus_settings").select("default_shift_id").eq("id", 1).maybeSingle(),
  ]);

  let defaultShift: ShiftOverview | null = null;
  if (settings?.default_shift_id) {
    const { data } = await supabase
      .from("shifts")
      .select("name, start_time, end_time, grace_minutes")
      .eq("id", settings.default_shift_id)
      .maybeSingle();
    if (data) defaultShift = data;
  }

  return (
    <AnalyticsDashboard
      data={analytics}
      defaultShift={defaultShift}
      nowIso={new Date().toISOString()}
    />
  );
}
