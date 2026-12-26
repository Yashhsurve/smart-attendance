import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  QrCode,
  Smartphone,
} from "lucide-react";
import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TodayTimeline } from "@/components/attendance/today-timeline";
import {
  APP_TIMEZONE,
  formatDuration,
  formatISTDate,
  formatISTTime,
  todayISTDateString,
} from "@/lib/time";
import { STATUS_META, getIsoWeekday, resolveRecordDisplayStatus } from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export const dynamic = "force-dynamic";

function getISTGreeting(now: Date): string {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function StaffHomePage() {
  const profile = await requirePageRole(["staff"]);
  const supabase = await createClient();
  const now = new Date();
  const today = todayISTDateString(now);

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
        attendanceDate: today,
        checkInAt: todayRec.check_in_at,
        checkOutAt: todayRec.check_out_at,
        needsReview: todayRec.needs_review,
        todayIST: today,
      })
    : null;

  const isCompleted = Boolean(todayRec?.check_in_at && todayRec?.check_out_at);
  const isCheckedInOnly = Boolean(todayRec?.check_in_at && !todayRec?.check_out_at);
  const firstName = profile.full_name.split(" ")[0] || profile.full_name;

  const heroHeadline = display
    ? display.displayStatus === "checked_in"
      ? "You're checked in"
      : display.displayStatus === "present"
        ? "Full day complete"
        : display.displayStatus === "late"
          ? "Checked in late"
          : display.displayStatus === "half_day"
            ? "Half-day recorded"
            : STATUS_META[display.displayStatus].label
    : todayHoliday
      ? todayHoliday.name
      : isWeekend
        ? "Weekly off today"
        : "Ready to check in";

  const statusBadge = display
    ? STATUS_META[display.displayStatus]
    : todayHoliday
      ? { label: "Holiday", variant: "secondary" as const }
      : isWeekend
        ? { label: "Weekend", variant: "outline" as const }
        : { label: "Not Checked In", variant: "outline" as const };

  return (
    <div className="flex flex-col gap-5 pt-2">
      {/* Calm Personal Greeting */}
      <header className="space-y-1 px-0.5">
        <p className="text-xs font-medium text-muted-foreground">
          {formatISTDate(`${today}T00:00:00+05:30`)} · IST
        </p>
        <h1 className="text-2xl font-bold tracking-tight">
          {getISTGreeting(now)}, {firstName}
        </h1>
      </header>

      {/* Past missing check-out reminder (shown only when needed) */}
      {openPastRecords && openPastRecords.length > 0 && (
        <Link
          href="/staff/requests?tab=corrections"
          className="flex items-start gap-3 rounded-2xl border border-[#FCD34D]/70 bg-status-warning-bg px-4 py-3.5 text-status-warning dark:border-[#644F23] transition-opacity hover:opacity-90"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 text-xs leading-relaxed">
            <p className="font-semibold">
              {openPastRecords.length} past day{openPastRecords.length === 1 ? "" : "s"} missing check-out
            </p>
            <p className="opacity-90">
              Tap to submit a correction for{" "}
              {formatISTDate(`${openPastRecords[0].attendance_date}T00:00:00+05:30`)}.
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 mt-0.5" />
        </Link>
      )}

      {/* ONE Main Hero Card: Today's Status + Signature Timeline Bar */}
      <Card className="border-border/80">
        <CardContent className="p-6 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                {shift?.name ?? "Today's status"}
              </p>
              <h2 className="text-2xl font-bold tracking-tight">{heroHeadline}</h2>
            </div>
            <Badge variant={statusBadge.variant} className="shrink-0">
              {statusBadge.label}
            </Badge>
          </div>

          {/* Primary numeric readout */}
          <div className="grid grid-cols-3 gap-3 rounded-xl bg-muted/60 p-3.5 text-center">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Check-In</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                {todayRec?.check_in_at ? formatISTTime(todayRec.check_in_at) : "—"}
              </p>
            </div>
            <div className="border-x border-border/80 px-2">
              <p className="text-[11px] font-medium text-muted-foreground">Check-Out</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                {todayRec?.check_out_at ? formatISTTime(todayRec.check_out_at) : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Duration</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                {todayRec?.work_minutes !== null && todayRec?.work_minutes !== undefined
                  ? formatDuration(todayRec.work_minutes)
                  : "—"}
              </p>
            </div>
          </div>

          {/* Signature Element: Today Timeline Bar */}
          {shift && (
            <TodayTimeline
              shiftStart={shift.start_time}
              shiftEnd={shift.end_time}
              graceMinutes={shift.grace_minutes}
              checkInAt={todayRec?.check_in_at ?? null}
              checkOutAt={todayRec?.check_out_at ?? null}
              nowIso={now.toISOString()}
            />
          )}

          {todayRec?.needs_review && (
            <div className="flex items-center gap-2.5 rounded-xl bg-status-warning-bg px-3.5 py-2.5 text-xs font-medium text-status-warning">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Flagged for Admin review (under 4 hours or missing check-out).</span>
            </div>
          )}

          {todayRec && todayRec.status !== "present" && todayRec.late_minutes > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              Arrived <span className="font-semibold text-foreground">{todayRec.late_minutes} min</span> past shift start.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Large Thumb-Reachable Primary Action */}
      {isCompleted ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#86EFAC]/70 bg-status-present-bg px-5 py-4 text-sm font-semibold text-status-present dark:border-[#245948]">
          <CheckCircle2 className="h-5 w-5" />
          <span>Attendance complete for today</span>
        </div>
      ) : (
        <Button
          asChild
          size="lg"
          className="h-14 w-full rounded-2xl text-base font-semibold shadow-[0_6px_20px_rgba(47,95,208,0.28)] dark:shadow-none"
        >
          <Link href="/staff/scan">
            <QrCode className="h-5 w-5" />
            {isCheckedInOnly ? "Scan QR to Check Out" : "Scan Kiosk QR"}
          </Link>
        </Button>
      )}

      {/* Calm Secondary Navigation Row */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <Link href="/staff/history" className="group">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between gap-2 p-4">
              <div className="space-y-0.5 min-w-0">
                <CalendarDays className="h-4 w-4 text-primary mb-1.5" />
                <p className="text-sm font-semibold">History</p>
                <p className="text-xs text-muted-foreground truncate">Monthly log</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
            </CardContent>
          </Card>
        </Link>

        <Link href="/staff/profile" className="group">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between gap-2 p-4">
              <div className="space-y-0.5 min-w-0">
                <Smartphone className="h-4 w-4 text-primary mb-1.5" />
                <p className="text-sm font-semibold">
                  {device ? "Device linked" : "Link phone"}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {device ? device.device_label || "Registered" : "On first scan"}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
