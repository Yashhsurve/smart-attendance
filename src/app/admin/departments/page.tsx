import { createClient } from "@/lib/supabase/server";
import { DepartmentsManager } from "@/components/admin/departments-manager";
import type { Department } from "@/types/database";

export default async function DepartmentsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("departments")
    .select("*")
    .order("name", { ascending: true });

  return <DepartmentsManager initialDepartments={(data ?? []) as Department[]} />;
}
