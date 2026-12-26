import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayISTDateString } from "@/lib/time";
import { StaffRequestsManager } from "@/components/staff/requests-manager";

export const dynamic = "force-dynamic";

export default async function StaffRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const profile = await requirePageRole(["staff"]);
  const params = await searchParams;
  const supabase = await createClient();
  const today = todayISTDateString();

  const [{ data: leaves }, { data: corrections }, { data: flaggedRecs }] =
    await Promise.all([
      supabase
        .from("leave_requests")
        .select("*")
        .eq("staff_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("attendance_corrections")
        .select("*")
        .eq("staff_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("attendance_records")
        .select("attendance_date, check_in_at, check_out_at, status, needs_review")
        .eq("staff_id", profile.id)
        .or(`needs_review.eq.true,and(check_in_at.not.is.null,check_out_at.is.null,attendance_date.lt.${today})`)
        .order("attendance_date", { ascending: false })
        .limit(10),
    ]);

  return (
    <StaffRequestsManager
      initialTab={params.tab === "corrections" ? "corrections" : "leaves"}
      initialLeaves={leaves ?? []}
      initialCorrections={corrections ?? []}
      flaggedDays={flaggedRecs ?? []}
    />
  );
}
