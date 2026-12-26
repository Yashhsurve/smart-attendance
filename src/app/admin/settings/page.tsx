import { createClient } from "@/lib/supabase/server";
import { SettingsManager } from "@/components/admin/settings-manager";
import { Alert } from "@/components/ui/alert";
import type { CampusSettings, Shift } from "@/types/database";

export default async function SettingsPage() {
  const supabase = await createClient();

  const [{ data: settings }, { data: shifts }] = await Promise.all([
    supabase.from("campus_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("shifts").select("*").order("created_at", { ascending: true }),
  ]);

  if (!settings) {
    return (
      <Alert variant="warning">
        <span>
          No <code>campus_settings</code> row found. Please run{" "}
          <code>supabase/migrations/0001_initial_schema.sql</code> in Supabase SQL Editor.
        </span>
      </Alert>
    );
  }

  return (
    <SettingsManager
      initialSettings={settings as CampusSettings}
      initialShifts={(shifts ?? []) as Shift[]}
    />
  );
}
