import { requirePageRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { KiosksManager } from "@/components/admin/kiosks-manager";
import type { Department, KioskListItem } from "@/types/database";

export default async function KiosksPage() {
  await requirePageRole(["admin"]);
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: kioskRows }, { data: departments }] = await Promise.all([
    admin
      .from("kiosks")
      .select(
        `
        id, kiosk_code, name, location_type, department_id,
        override_lat, override_lng, override_radius_meters,
        is_active, last_heartbeat_at, created_at, updated_at,
        profile:profiles!inner (id, email, full_name, is_active, must_change_password),
        department:departments (id, code, name)
      `
      )
      .order("created_at", { ascending: false }),
    supabase.from("departments").select("*").order("name", { ascending: true }),
  ]);

  const initialKiosks: KioskListItem[] = (kioskRows ?? []).map((row) => ({
    ...row,
    profile: Array.isArray(row.profile) ? row.profile[0] : row.profile,
    department: Array.isArray(row.department) ? row.department[0] : row.department ?? null,
  })) as KioskListItem[];

  return (
    <KiosksManager
      initialKiosks={initialKiosks}
      departments={(departments ?? []) as Department[]}
    />
  );
}
