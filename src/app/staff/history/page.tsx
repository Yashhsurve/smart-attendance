import Link from "next/link";
import { ChevronLeft, ChevronRight, AlertTriangle } from "lucide-react";
import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration, formatISTDate, formatISTTime, todayISTDateString } from "@/lib/time";
import {
  STATUS_META,
  currentISTMonth,
  getIsoWeekday,
  listDatesInMonth,
  resolveRecordDisplayStatus,
} from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export const dynamic = "force-dynamic";

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export default async function StaffHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const profile = await requirePageRole(["staff"]);
  const params = await searchParams;
  const month =
    params.month && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : currentISTMonth();

  const dates = listDatesInMonth(month);
  const startDate = dates[0];
  const endDate = dates[dates.length - 1];
  const today = todayISTDateString();

  const supabase = await createClient();

  const [{ data: staff }, { data: records }, { data: holidays }, { data: leaves }] =
    await Promise.all([
      supabase
        .from("staff_profiles")
        .select("joined_on, shift:shifts(working_days)")
        .eq("id", profile.id)
        .maybeSingle(),
      supabase
        .from("attendance_records")
        .select("*")
        .eq("staff_id", profile.id)
        .gte("attendance_date", startDate)
        .lte("attendance_date", endDate),
      supabase
        .from("holidays")
        .select("holiday_date, name")
        .gte("holiday_date", startDate)
        .lte("holiday_date", endDate),
      supabase
        .from("leave_requests")
        .select("start_date, end_date, leave_type")
        .eq("staff_id", profile.id)
        .eq("status", "approved")
        .lte("start_date", endDate)
        .gte("end_date", startDate),
    ]);

  const shift = staff?.shift
    ? Array.isArray(staff.shift)
      ? staff.shift[0]
      : staff.shift
    : null;
  const workingDays: number[] = shift?.working_days ?? [1, 2, 3, 4, 5, 6];
  const joinedOn = staff?.joined_on ?? "2000-01-01";

  const recByDate = new Map((records ?? []).map((r) => [r.attendance_date, r]));
  const holidayByDate = new Map((holidays ?? []).map((h) => [h.holiday_date, h.name]));

  function isOnApprovedLeave(dateStr: string) {
    return (leaves ?? []).some(
      (l) => dateStr >= l.start_date && dateStr <= l.end_date
    );
  }

  let presentCount = 0;
  let lateCount = 0;
  let halfDayCount = 0;
  let missingCheckoutCount = 0;
  let absentCount = 0;

  const daysToShow = dates
    .filter((d) => d <= today && d >= joinedOn)
    .reverse()
    .map((dateStr) => {
      const rec = recByDate.get(dateStr);
      if (rec) {
        const resolved = resolveRecordDisplayStatus({
          recordStatus: rec.status as AttendanceStatus,
          attendanceDate: dateStr,
          checkInAt: rec.check_in_at,
          checkOutAt: rec.check_out_at,
          needsReview: rec.needs_review,
          todayIST: today,
        });
        if (resolved.displayStatus === "present") presentCount++;
        else if (resolved.displayStatus === "late") lateCount++;
        else if (resolved.displayStatus === "half_day") halfDayCount++;
        else if (resolved.displayStatus === "missing_checkout") missingCheckoutCount++;
        else if (resolved.displayStatus === "absent") absentCount++;

        return {
          dateStr,
          status: resolved.displayStatus,
          needsReview: resolved.needsReview,
          checkInAt: rec.check_in_at,
          checkOutAt: rec.check_out_at,
          workMinutes: rec.work_minutes,
          lateMinutes: rec.late_minutes,
          note: null as string | null,
        };
      }

      const holidayName = holidayByDate.get(dateStr);
      if (holidayName) {
        return {
          dateStr,
          status: "holiday" as const,
          needsReview: false,
          checkInAt: null,
          checkOutAt: null,
          workMinutes: null,
          lateMinutes: 0,
          note: holidayName,
        };
      }

      if (!workingDays.includes(getIsoWeekday(dateStr))) {
        return {
          dateStr,
          status: "weekend" as const,
          needsReview: false,
          checkInAt: null,
          checkOutAt: null,
          workMinutes: null,
          lateMinutes: 0,
          note: null,
        };
      }

      if (isOnApprovedLeave(dateStr)) {
        return {
          dateStr,
          status: "on_leave" as const,
          needsReview: false,
          checkInAt: null,
          checkOutAt: null,
          workMinutes: null,
          lateMinutes: 0,
          note: "Approved Leave",
        };
      }

      // Past working day without scan, holiday, or leave = absent
      if (dateStr < today) {
        absentCount++;
        return {
          dateStr,
          status: "absent" as const,
          needsReview: false,
          checkInAt: null,
          checkOutAt: null,
          workMinutes: null,
          lateMinutes: 0,
          note: null,
        };
      }

      return null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="outline" size="icon">
          <Link href={`/staff/history?month=${shiftMonth(month, -1)}`}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-base font-bold">{formatMonthLabel(month)}</h1>
        <Button asChild variant="outline" size="icon">
          <Link href={`/staff/history?month=${shiftMonth(month, 1)}`}>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-5 gap-1.5 text-center">
        {[
          { label: "Present", val: presentCount, color: "text-emerald-600 dark:text-emerald-400" },
          { label: "Late", val: lateCount, color: "text-amber-600 dark:text-amber-400" },
          { label: "Half", val: halfDayCount, color: "text-amber-600 dark:text-amber-400" },
          { label: "Review", val: missingCheckoutCount, color: "text-orange-600 dark:text-orange-400" },
          { label: "Absent", val: absentCount, color: "text-destructive" },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-2">
              <p className={`text-lg font-bold ${item.color}`}>{item.val}</p>
              <p className="text-[10px] text-muted-foreground">{item.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {daysToShow.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No attendance entries for this month yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {daysToShow.map((row) => {
            const meta = STATUS_META[row.status];
            return (
              <Card key={row.dateStr}>
                <CardContent className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold">
                      {formatISTDate(`${row.dateStr}T00:00:00+05:30`)}
                    </p>
                    {row.checkInAt ? (
                      <p className="font-mono text-xs text-muted-foreground">
                        {formatISTTime(row.checkInAt)} →{" "}
                        {row.checkOutAt ? formatISTTime(row.checkOutAt) : "—"}
                        {row.workMinutes !== null && ` (${formatDuration(row.workMinutes)})`}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {row.note || (row.status === "weekend" ? "Weekly off" : "No scan recorded")}
                      </p>
                    )}
                    {row.needsReview && (
                      <p className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3 w-3" />
                        Flagged for Admin review
                      </p>
                    )}
                  </div>
                  <Badge variant={meta.variant} className="shrink-0 text-[11px]">
                    {meta.label}
                  </Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
