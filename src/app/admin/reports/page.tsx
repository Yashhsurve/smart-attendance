import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { generateAttendanceReport, type ReportMode } from "@/lib/reports";
import { todayISTDateString } from "@/lib/time";
import { ReportsManager } from "@/components/admin/reports-manager";
import type { Department } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string;
    date?: string;
    month?: string;
    departmentId?: string;
    status?: string;
    search?: string;
  }>;
}) {
  await requirePageRole(["admin"]);
  const params = await searchParams;
  const today = todayISTDateString();

  const mode: ReportMode = params.mode === "monthly" ? "monthly" : "daily";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const month =
    params.month && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : today.slice(0, 7);
  const departmentId = params.departmentId ?? "all";
  const status = params.status ?? "all";
  const search = params.search ?? "";

  const supabase = await createClient();
  const [{ data: departments }, report] = await Promise.all([
    supabase.from("departments").select("*").order("name", { ascending: true }),
    generateAttendanceReport({
      mode,
      date,
      month,
      departmentId,
      status,
      search,
    }),
  ]);

  return (
    <ReportsManager
      report={report}
      departments={(departments ?? []) as Department[]}
      initialFilters={{ mode, date, month, departmentId, status, search }}
    />
  );
}
