import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { StaffManager } from "@/components/admin/staff-manager";
import type { Department, Shift, StaffListItem } from "@/types/database";

export default async function StaffPage() {
  await requirePageRole(["admin"]);
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: departments }, { data: shifts }, { data: settings }, { data: staffRows }, { data: deviceRows }] =
    await Promise.all([
      supabase.from("departments").select("*").order("name", { ascending: true }),
      supabase.from("shifts").select("*").order("created_at", { ascending: true }),
      supabase.from("campus_settings").select("default_shift_id").eq("id", 1).maybeSingle(),
      admin
        .from("staff_profiles")
        .select(
          `
          id,
          employee_code,
          department_id,
          shift_id,
          designation,
          appointment_type,
          gender,
          phone,
          address,
          joined_on,
          left_on,
          profile:profiles!inner (
            id, email, full_name, role, avatar_path, must_change_password, is_active, deactivated_at, created_at, updated_at
          ),
          department:departments (id, code, name),
          shift:shifts (id, name, start_time, end_time)
        `
        )
        .order("created_at", { ascending: false }),
      admin
        .from("staff_devices")
        .select("id, staff_id, device_label, registered_at, last_used_at")
        .eq("is_active", true),
    ]);

  const deviceByStaff = new Map((deviceRows ?? []).map((d) => [d.staff_id, d]));

  const avatarPaths = (staffRows ?? [])
    .map((s) => {
      const p = Array.isArray(s.profile) ? s.profile[0] : s.profile;
      return p?.avatar_path;
    })
    .filter((p): p is string => Boolean(p));

  const signedUrlMap = new Map<string, string>();
  if (avatarPaths.length > 0) {
    const { data: signed } = await admin.storage
      .from("staff-photos")
      .createSignedUrls(avatarPaths, 3600);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlMap.set(item.path, item.signedUrl);
      }
    }
  }

  const initialStaff: StaffListItem[] = (staffRows ?? []).map((row) => {
    const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    const department = Array.isArray(row.department) ? row.department[0] : row.department;
    const shift = Array.isArray(row.shift) ? row.shift[0] : row.shift;
    return {
      ...row,
      profile,
      department: department ?? null,
      shift: shift ?? null,
      active_device: deviceByStaff.get(row.id) ?? null,
      avatar_url: profile?.avatar_path ? signedUrlMap.get(profile.avatar_path) ?? null : null,
    } as StaffListItem;
  });

  return (
    <StaffManager
      initialStaff={initialStaff}
      departments={(departments ?? []) as Department[]}
      shifts={(shifts ?? []) as Shift[]}
      defaultShiftId={settings?.default_shift_id ?? null}
    />
  );
}
