import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  QrCode,
  Smartphone,
} from "lucide-react";
import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  formatDuration,
  formatISTDate,
  formatISTTime,
  formatTime12h,
  todayISTDateString,
} from "@/lib/time";
import { STATUS_META, getIsoWeekday, resolveRecordDisplayStatus } from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function StaffHomePage() {
  const profile = await requirePageRole(["staff"]);
  const supabase = await createClient();
  const today = todayISTDateString();

  const [
    { data: staff },
    { data: todayRec },
    { data: todayHoliday },
    { data: device },
    { data: openPastRecords },
  ] = await Promise.all([
    supabase
      .from("staff_profiles")
      .select(
        `
        employee_code, designation,
        shift:shifts (name, start_time, end_time, grace_minutes, working_days)
      `
      )
      .eq("id", profile.id)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("*")
      .eq("staff_id", profile.id)
      .eq("attendance_date", today)
      .maybeSingle(),
    supabase
      .from("holidays")
      .select("name, holiday_type")
      .eq("holiday_date", today)
      .maybeSingle(),
    supabase
      .from("staff_devices")
      .select("device_label")
      .eq("staff_id", profile.id)
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("attendance_date")
      .eq("staff_id", profile.id)
      .lt("attendance_date", today)
      .not("check_in_at", "is", null)
      .is("check_out_at", null)
      .order("attendance_date", { ascending: false })
      .limit(3),
  ]);

  const shift = staff?.shift
    ? Array.isArray(staff.shift)
      ? staff.shift[0]
      : staff.shift
    : null;

  const isWeekend = shift
    ? !shift.working_days.includes(getIsoWeekday(today))
    : false;

  const display = todayRec
    ? resolveRecordDisplayStatus({
        recordStatus: todayRec.status as AttendanceStatus,
        attendanceDate: todayRec.attendance_date,
        checkInAt: todayRec.check_in_at,
        checkOutAt: todayRec.check_out_at,
        needsReview: todayRec.needs_review,
        todayIST: today,
      })
    : null;

  const isCompleted = Boolean(todayRec?.check_in_at && todayRec?.check_out_at);
  const isCheckedInOnly = Boolean(todayRec?.check_in_at && !todayRec?.check_out_at);

  return (
    <div className="space-y-4">
      <div className="pt-1">
        <p className="text-xs font-medium text-muted-foreground">
          {formatISTDate(`${today}T00:00:00+05:30`)} · IST
        </p>
        <h1 className="text-xl font-bold tracking-tight">
          Hi, {profile.full_name.split(" ")[0]}
        </h1>
      </div>

      {/* Warning for any past-day missing check-out */}
      {openPastRecords && openPastRecords.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-semibold">
              {openPastRecords.length} past day(s) flagged for missing check-out
            </p>
            <p>
              Latest:{" "}
              {formatISTDate(`${openPastRecords[0].attendance_date}T00:00:00+05:30`)}.{" "}
              <Link href="/staff/requests?tab=corrections" className="underline font-medium">
                Submit a correction request
              </Link>
              .
            </p>
          </div>
        </Alert>
      )}

      {/* Today's Status Card */}
      <Card className="overflow-hidden border-primary/20">
        <CardHeader className="bg-primary/5 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Today&apos;s Attendance</CardTitle>
              <CardDescription className="text-xs">
                {shift
                  ? `${formatTime12h(shift.start_time)} – ${formatTime12h(shift.end_time)}`
                  : "Shift not assigned"}
              </CardDescription>
            </div>
            {display ? (
              <Badge variant={STATUS_META[display.displayStatus].variant}>
                {STATUS_META[display.displayStatus].label}
              </Badge>
            ) : todayHoliday ? (
              <Badge variant="secondary">Holiday</Badge>
            ) : isWeekend ? (
              <Badge variant="outline">Weekend</Badge>
            ) : (
              <Badge variant="outline">Not Checked In</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          {todayHoliday && !todayRec && (
            <p className="text-xs text-muted-foreground">
              Today is a holiday: <strong>{todayHoliday.name}</strong>.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <LogIn className="h-3.5 w-3.5" />
                Check-In
              </p>
              <p className="mt-1 font-mono text-base font-bold">
                {todayRec?.check_in_at ? formatISTTime(todayRec.check_in_at) : "—"}
              </p>
              {todayRec && todayRec.late_minutes > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  {todayRec.late_minutes} min late
                </p>
              )}
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <LogOut className="h-3.5 w-3.5" />
                Check-Out
              </p>
              <p className="mt-1 font-mono text-base font-bold">
                {todayRec?.check_out_at ? formatISTTime(todayRec.check_out_at) : "—"}
              </p>
              {todayRec?.work_minutes !== null && todayRec?.work_minutes !== undefined && (
                <p className="text-[11px] text-muted-foreground">
                  {formatDuration(todayRec.work_minutes)} worked
                </p>
              )}
            </div>
          </div>

          {todayRec?.needs_review && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              Flagged for admin review (short shift below 4 hours or missing check-out).
            </p>
          )}

          {isCompleted ? (
            <div className="flex items-center justify-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Today&apos;s attendance is complete
            </div>
          ) : (
            <Button asChild size="lg" className="w-full h-12 text-base shadow-sm">
              <Link href="/staff/scan">
                <QrCode className="h-5 w-5" />
                {isCheckedInOnly ? "Scan QR to Check Out" : "Scan Kiosk QR to Check In"}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Quick Info Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <Link href="/staff/history">
          <Card className="h-full transition-colors hover:bg-accent/30">
            <CardContent className="flex flex-col gap-1.5 p-4">
              <CalendarDays className="h-5 w-5 text-primary" />
              <p className="text-sm font-semibold">My History</p>
              <p className="text-xs text-muted-foreground">Monthly attendance log</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/staff/profile">
          <Card className="h-full transition-colors hover:bg-accent/30">
            <CardContent className="flex flex-col gap-1.5 p-4">
              <Smartphone className="h-5 w-5 text-primary" />
              <p className="text-sm font-semibold">
                {device ? "Phone Bound" : "Device Ready"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {device ? device.device_label || "Registered" : "Binds on first scan"}
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {shift && (
        <Card>
          <CardContent className="flex items-center gap-3 p-4 text-xs text-muted-foreground">
            <Clock className="h-4 w-4 shrink-0 text-primary" />
            <span>
              On-time grace period: <strong>{shift.grace_minutes} min</strong> after{" "}
              {formatTime12h(shift.start_time)}.
            </span>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
