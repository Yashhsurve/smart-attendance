import { createClient } from "@/lib/supabase/server";
import { HolidaysManager } from "@/components/admin/holidays-manager";
import type { Holiday } from "@/types/database";

export default async function HolidaysPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("holidays")
    .select("*")
    .order("holiday_date", { ascending: true });

  return <HolidaysManager initialHolidays={(data ?? []) as Holiday[]} />;
}
