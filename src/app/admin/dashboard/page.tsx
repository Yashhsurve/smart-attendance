import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  MapPin,
  Monitor,
  Settings,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatTime12h, formatWorkingDays, todayISTDateString } from "@/lib/time";

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const today = todayISTDateString();

  const [
    { count: activeStaff },
    { count: totalStaff },
    { count: activeDepts },
    { count: activeShifts },
    { count: upcomingHolidays },
    { count: activeKiosks },
    { data: settings },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "staff")
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "staff"),
    supabase
      .from("departments")
      .select("*", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("shifts")
      .select("*", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("holidays")
      .select("*", { count: "exact", head: true })
      .gte("holiday_date", today),
    supabase
      .from("kiosks")
      .select("*", { count: "exact", head: true })
      .eq("is_active", true),
    supabase.from("campus_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  let defaultShiftSummary = "No default shift selected";
  if (settings?.default_shift_id) {
    const { data: shift } = await supabase
      .from("shifts")
      .select("name, start_time, end_time, working_days")
      .eq("id", settings.default_shift_id)
      .maybeSingle();
    if (shift) {
      defaultShiftSummary = `${formatTime12h(shift.start_time)} – ${formatTime12h(shift.end_time)} (${formatWorkingDays(shift.working_days)})`;
    }
  }

  const statCards = [
    {
      label: "Active Staff",
      value: activeStaff ?? 0,
      hint: `${totalStaff ?? 0} total (deactivated kept safely)`,
      href: "/admin/staff",
      icon: Users,
    },
    {
      label: "Departments",
      value: activeDepts ?? 0,
      hint: "Active academic & admin units",
      href: "/admin/departments",
      icon: Building2,
    },
    {
      label: "Shifts",
      value: activeShifts ?? 0,
      hint: defaultShiftSummary,
      href: "/admin/shifts",
      icon: Clock,
    },
    {
      label: "Upcoming Holidays",
      value: upcomingHolidays ?? 0,
      hint: "From today onward (IST)",
      href: "/admin/holidays",
      icon: CalendarDays,
    },
    {
      label: "Active Kiosks",
      value: activeKiosks ?? 0,
      hint: "QR display screens configured",
      href: "/admin/kiosks",
      icon: Monitor,
    },
    {
      label: "Campus Radius",
      value: `${settings?.campus_radius_meters ?? 150} m`,
      hint: `QR rotates every ${settings?.qr_rotation_seconds ?? 30}s`,
      href: "/admin/settings",
      icon: MapPin,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Dashboard"
        description={`Phase 1 setup overview for ${settings?.college_name ?? "your college"}. Analytics charts arrive in Phase 4.`}
        action={
          <Button asChild size="sm">
            <Link href="/admin/staff">
              <Users className="h-4 w-4" />
              Manage Staff
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group">
              <Card className="h-full transition-colors hover:border-primary/40 hover:bg-accent/20">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {card.label}
                  </CardTitle>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{card.value}</div>
                  <p className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="truncate">{card.hint}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">Phase 1 Setup Checklist</CardTitle>
            <CardDescription>
              Complete these before moving to Phase 2 (Kiosk QR & phone check-in/out).
            </CardDescription>
          </div>
          <Badge variant="secondary">Phase 1 Active</Badge>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/admin/departments"
            className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-medium">1. Add college departments</p>
              <p className="text-xs text-muted-foreground">e.g., CO, IT, ME, Admin Office</p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          <Link
            href="/admin/settings"
            className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-medium">2. Set campus GPS & shift defaults</p>
              <p className="text-xs text-muted-foreground">College name, coordinates, 150 m radius</p>
            </div>
            <Settings className="h-4 w-4 text-muted-foreground" />
          </Link>
          <Link
            href="/admin/staff"
            className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-medium">3. Add staff accounts</p>
              <p className="text-xs text-muted-foreground">Temp password forced change on first login</p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          <Link
            href="/admin/kiosks"
            className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-medium">4. Create a kiosk display login</p>
              <p className="text-xs text-muted-foreground">Used for the rotating 30s QR screen</p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
