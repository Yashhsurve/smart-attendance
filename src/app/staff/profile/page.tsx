import { BadgeCheck, Building2, Clock, Smartphone } from "lucide-react";
import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  formatDuration,
  formatISTDateTime,
  formatTime12h,
  formatWorkingDays,
} from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function StaffProfilePage() {
  const profile = await requirePageRole(["staff"]);
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: staff }, { data: device }] = await Promise.all([
    supabase
      .from("staff_profiles")
      .select(
        `
        employee_code, designation, appointment_type, phone, address, joined_on,
        department:departments (name, code),
        shift:shifts (name, start_time, end_time, grace_minutes, half_day_threshold_minutes, full_day_threshold_minutes, working_days)
      `
      )
      .eq("id", profile.id)
      .maybeSingle(),
    supabase
      .from("staff_devices")
      .select("device_label, registered_at, last_used_at")
      .eq("staff_id", profile.id)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  let avatarUrl: string | null = null;
  if (profile.avatar_path) {
    const { data: signed } = await admin.storage
      .from("staff-photos")
      .createSignedUrl(profile.avatar_path, 3600);
    avatarUrl = signed?.signedUrl ?? null;
  }

  const department = staff?.department
    ? Array.isArray(staff.department)
      ? staff.department[0]
      : staff.department
    : null;
  const shift = staff?.shift
    ? Array.isArray(staff.shift)
      ? staff.shift[0]
      : staff.shift
    : null;

  const initials = profile.full_name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex items-center gap-4 p-5">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={profile.full_name}
              className="h-14 w-14 rounded-full object-cover border shrink-0"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-lg font-bold text-primary">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">{profile.full_name}</h1>
            <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {staff?.employee_code && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {staff.employee_code}
                </Badge>
              )}
              <Badge variant="success" className="text-[10px]">
                <BadgeCheck className="h-3 w-3" />
                Active
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Building2 className="h-4 w-4 text-primary" />
            Department & Role
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="font-medium">{department?.name ?? "—"}</p>
          <p className="text-xs text-muted-foreground capitalize">
            {staff?.designation ?? "—"} · {staff?.appointment_type ?? "—"}
          </p>
          {staff?.phone && (
            <p className="text-xs text-muted-foreground">Mobile: {staff.phone}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-primary" />
            Assigned Shift Rules
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-xs text-muted-foreground">
          {shift ? (
            <>
              <p className="text-sm font-medium text-foreground">{shift.name}</p>
              <p>
                {formatTime12h(shift.start_time)} – {formatTime12h(shift.end_time)} ·{" "}
                {formatWorkingDays(shift.working_days)}
              </p>
              <p>Grace period: {shift.grace_minutes} min</p>
              <p>
                Full day: ≥ {formatDuration(shift.full_day_threshold_minutes)} · Below{" "}
                {formatDuration(shift.half_day_threshold_minutes)} flagged for review
              </p>
            </>
          ) : (
            <p>No shift assigned.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Smartphone className="h-4 w-4 text-primary" />
            Registered Device
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-xs text-muted-foreground">
          {device ? (
            <>
              <p className="text-sm font-medium text-foreground">
                {device.device_label || "Registered phone"}
              </p>
              <p>Bound: {formatISTDateTime(device.registered_at)}</p>
              <p>Last scan: {formatISTDateTime(device.last_used_at)}</p>
              <p className="pt-1">
                Only this browser/phone can mark your attendance. If you switch phones, ask
                your Admin to click <strong>Reset</strong> on your profile.
              </p>
            </>
          ) : (
            <p>
              No phone registered yet. Your first successful QR scan will lock your account
              to that phone.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
