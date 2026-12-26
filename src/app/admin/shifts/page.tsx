import { createClient } from "@/lib/supabase/server";
import { ShiftsManager } from "@/components/admin/shifts-manager";
import type { Shift } from "@/types/database";

export default async function ShiftsPage() {
  const supabase = await createClient();
  const [{ data: shifts }, { data: settings }] = await Promise.all([
    supabase.from("shifts").select("*").order("created_at", { ascending: true }),
    supabase.from("campus_settings").select("default_shift_id").eq("id", 1).maybeSingle(),
  ]);

  return (
    <ShiftsManager
      initialShifts={(shifts ?? []) as Shift[]}
      defaultShiftId={settings?.default_shift_id ?? null}
    />
  );
}
