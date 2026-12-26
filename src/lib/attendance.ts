import type { AttendanceStatus } from "@/types/database";
import { APP_TIMEZONE } from "@/lib/time";

export const STATUS_META: Record<
  AttendanceStatus | "checked_in",
  {
    label: string;
    variant: "success" | "warning" | "destructive" | "secondary" | "outline" | "default";
  }
> = {
  present: { label: "Present", variant: "success" },
  late: { label: "Late", variant: "warning" },
  half_day: { label: "Half-Day", variant: "warning" },
  absent: { label: "Absent", variant: "destructive" },
  on_leave: { label: "On Leave", variant: "default" },
  holiday: { label: "Holiday", variant: "secondary" },
  weekend: { label: "Weekend", variant: "outline" },
  missing_checkout: { label: "Missing Check-Out", variant: "destructive" },
  checked_in: { label: "Checked In", variant: "default" },
};

/** Returns ISO weekday 1 (Mon) .. 7 (Sun) for a YYYY-MM-DD date string */
export function getIsoWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  return day === 0 ? 7 : day;
}

/** Returns current month string YYYY-MM in Asia/Kolkata */
export function currentISTMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}

/** Lists all YYYY-MM-DD dates in a YYYY-MM month */
export function listDatesInMonth(monthStr: string): string[] {
  const [y, m] = monthStr.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return [];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dates.push(
      `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    );
  }
  return dates;
}

/**
 * Resolves the display status of an attendance row without ever treating a
 * past-day missing check-out as present or absent.
 */
export function resolveRecordDisplayStatus(params: {
  recordStatus: AttendanceStatus;
  attendanceDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  needsReview: boolean;
  todayIST: string;
}): { displayStatus: AttendanceStatus | "checked_in"; needsReview: boolean } {
  if (params.checkInAt && !params.checkOutAt) {
    if (params.attendanceDate < params.todayIST) {
      return { displayStatus: "missing_checkout", needsReview: true };
    }
    return { displayStatus: "checked_in", needsReview: params.needsReview };
  }
  return { displayStatus: params.recordStatus, needsReview: params.needsReview };
}
