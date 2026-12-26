import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StaffShell } from "@/components/layout/staff-shell";

export const dynamic = "force-dynamic";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageRole(["staff"]);
  const supabase = await createClient();

  const { data: settings } = await supabase
    .from("campus_settings")
    .select("college_name")
    .eq("id", 1)
    .maybeSingle();

  return (
    <StaffShell collegeName={settings?.college_name ?? "Smart Attendance"}>
      {children}
    </StaffShell>
  );
}
