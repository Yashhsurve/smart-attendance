import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { QrCode, Smartphone, Clock, Building2, BadgeCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { formatTime12h, formatWorkingDays } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function StaffHomePage() {
  const profile = await requirePageRole(["staff"]);
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: staff }, { data: device }, { data: settings }] = await Promise.all([
    supabase
      .from("staff_profiles")
      .select(
        `
        employee_code, designation, appointment_type, phone, joined_on,
        department:departments (name, code),
        shift:shifts (name, start_time, end_time, grace_minutes, working_days)
      `
      )
      .eq("id", profile.id)
      .maybeSingle(),
    supabase
      .from("staff_devices")
      .select("device_label, registered_at")
      .eq("staff_id", profile.id)
      .eq("is_active", true)
      .maybeSingle(),
    supabase.from("campus_settings").select("college_name").eq("id", 1).maybeSingle(),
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
    <div className="min-h-screen bg-background pb-10">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <QrCode className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold truncate">
            {settings?.college_name ?? "Smart Attendance"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <SignOutButton label="" variant="ghost" size="icon" title="Sign out" />
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 p-4">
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

        <Card className="border-dashed">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4 text-primary" />
              QR Check-In / Check-Out
            </CardTitle>
            <CardDescription>
              Camera scanner and campus radius check are coming in Phase 2.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Badge variant="secondary">Phase 2 Next</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Your Work Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <Building2 className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">{department?.name ?? "—"}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {staff?.designation ?? "—"} · {staff?.appointment_type ?? "—"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">{shift?.name ?? "—"}</p>
                <p className="text-xs text-muted-foreground">
                  {shift
                    ? `${formatTime12h(shift.start_time)} – ${formatTime12h(shift.end_time)} · ${formatWorkingDays(shift.working_days)}`
                    : "—"}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Smartphone className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">
                  {device ? device.device_label || "Registered phone" : "No phone bound yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {device
                    ? "Only this device can mark your attendance."
                    : "Your first QR scan in Phase 2 will register this phone."}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
