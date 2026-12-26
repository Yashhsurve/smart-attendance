import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/components/layout/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requirePageRole(["admin"]);
  const supabase = await createClient();

  const { data: settings } = await supabase
    .from("campus_settings")
    .select("college_name")
    .eq("id", 1)
    .maybeSingle();

  return (
    <AdminShell
      profile={profile}
      collegeName={settings?.college_name ?? "Smart College Campus"}
    >
      {children}
    </AdminShell>
  );
}
