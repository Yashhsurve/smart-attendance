import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { KioskDisplay } from "@/components/kiosk/kiosk-display";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const profile = await requirePageRole(["kiosk"]);
  const supabase = await createClient();

  const [{ data: kiosk }, { data: settings }] = await Promise.all([
    supabase
      .from("kiosks")
      .select("kiosk_code, name")
      .eq("id", profile.id)
      .maybeSingle(),
    supabase
      .from("campus_settings")
      .select("college_name, qr_rotation_seconds")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  return (
    <KioskDisplay
      initialKioskName={kiosk?.name ?? profile.full_name}
      initialKioskCode={kiosk?.kiosk_code ?? "KIOSK"}
      initialCollegeName={settings?.college_name ?? "Smart College Campus"}
      initialRotationSeconds={settings?.qr_rotation_seconds ?? 30}
    />
  );
}
