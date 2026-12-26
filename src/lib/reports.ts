import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayISTDateString } from "@/lib/time";
import {
  getIsoWeekday,
  listDatesInMonth,
  resolveRecordDisplayStatus,
} from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export type ReportMode = "daily" | "monthly";
export type ReportRowStatus = AttendanceStatus | "checked_in";

export interface ReportFilter {
  mode: ReportMode;
  date?: string; // YYYY-MM-DD (daily)
  month?: string; // YYYY-MM (monthly)
  departmentId?: string;
  status?: string;
  search?: string;
}

export interface ReportRow {
  attendance_date: string;
  staff_id: string;
  employee_code: string;
  full_name: string;
  email: string;
  department_id: string;
  department_code: string;
  department_name: string;
  designation: string;
  appointment_type: string;
  phone: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  late_minutes: number;
  work_minutes: number | null;
  status: ReportRowStatus;
  needs_review: boolean;
  source: string | null;
  note: string | null;
}

export interface ReportSummary {
  total: number;
  present: number;
  late: number;
  half_day: number;
  missing_checkout: number;
  checked_in: number;
  absent: number;
  on_leave: number;
  holiday: number;
  weekend: number;
  needs_review: number;
}

export interface GeneratedReport {
  collegeName: string;
  mode: ReportMode;
  periodLabel: string;
  startDate: string;
  endDate: string;
  rows: ReportRow[];
  summary: ReportSummary;
}

function emptySummary(): ReportSummary {
  return {
    total: 0,
    present: 0,
    late: 0,
    half_day: 0,
    missing_checkout: 0,
    checked_in: 0,
    absent: 0,
    on_leave: 0,
    holiday: 0,
    weekend: 0,
    needs_review: 0,
  };
}

/**
 * Generates unified daily or monthly attendance reports.
 * Always keeps missing_checkout and short-shift (< 4h) rows clearly flagged
 * with needs_review=true, never silently counting missing_checkout as present or absent.
 * Preserves history for deactivated staff during dates they were employed.
 */
export async function generateAttendanceReport(
  filter: ReportFilter
): Promise<GeneratedReport> {
  const admin = createAdminClient();
  const todayIST = todayISTDateString();

  const mode: ReportMode = filter.mode === "monthly" ? "monthly" : "daily";
  let dates: string[];
  let startDate: string;
  let endDate: string;
  let periodLabel: string;

  if (mode === "monthly") {
    const month =
      filter.month && /^\d{4}-\d{2}$/.test(filter.month)
        ? filter.month
        : todayIST.slice(0, 7);
    const allMonthDates = listDatesInMonth(month);
    startDate = allMonthDates[0];
    endDate = allMonthDates[allMonthDates.length - 1];
    dates = allMonthDates.filter((d) => d <= todayIST);
    const [y, m] = month.split("-").map(Number);
    periodLabel = new Intl.DateTimeFormat("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, 1)));
  } else {
    const date =
      filter.date && /^\d{4}-\d{2}-\d{2}$/.test(filter.date)
        ? filter.date
        : todayIST;
    dates = [date];
    startDate = date;
    endDate = date;
    periodLabel = new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date(`${date}T00:00:00+05:30`));
  }

  const [
    { data: settings },
    { data: staffRows },
    { data: recordRows },
    { data: holidayRows },
    { data: leaveRows },
  ] = await Promise.all([
    admin.from("campus_settings").select("college_name").eq("id", 1).maybeSingle(),
    admin
      .from("staff_profiles")
      .select(
        `
        id, employee_code, department_id, shift_id, designation, appointment_type,
        phone, joined_on, left_on,
        profile:profiles!inner (full_name, email, is_active),
        department:departments (id, code, name),
        shift:shifts (id, working_days)
      `
      )
      .order("employee_code", { ascending: true }),
    admin
      .from("attendance_records")
      .select("*")
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate),
    admin
      .from("holidays")
      .select("holiday_date, name")
      .gte("holiday_date", startDate)
      .lte("holiday_date", endDate),
    admin
      .from("leave_requests")
      .select("staff_id, start_date, end_date, leave_type, is_half_day")
      .eq("status", "approved")
      .lte("start_date", endDate)
      .gte("end_date", startDate),
  ]);

  const recordMap = new Map(
    (recordRows ?? []).map((r) => [`${r.staff_id}:${r.attendance_date}`, r])
  );
  const holidayMap = new Map(
    (holidayRows ?? []).map((h) => [h.holiday_date, h.name])
  );

  // Index approved leaves by staff_id for quick lookup
  const leavesByStaff = new Map<
    string,
    Array<{ start_date: string; end_date: string; leave_type: string; is_half_day: boolean }>
  >();
  for (const lv of leaveRows ?? []) {
    const arr = leavesByStaff.get(lv.staff_id) ?? [];
    arr.push(lv);
    leavesByStaff.set(lv.staff_id, arr);
  }

  const query = (filter.search ?? "").trim().toLowerCase();
  const rows: ReportRow[] = [];

  for (const dateStr of dates) {
    const holidayName = holidayMap.get(dateStr) ?? null;

    for (const s of staffRows ?? []) {
      const profile = Array.isArray(s.profile) ? s.profile[0] : s.profile;
      const department = Array.isArray(s.department) ? s.department[0] : s.department;
      const shift = Array.isArray(s.shift) ? s.shift[0] : s.shift;

      if (!profile) continue;
      if (filter.departmentId && filter.departmentId !== "all" && s.department_id !== filter.departmentId) {
        continue;
      }

      // Skip staff who hadn't joined yet or had already left before dateStr
      if (dateStr < s.joined_on) continue;
      if (s.left_on && dateStr > s.left_on) continue;

      if (query) {
        const hay = `${profile.full_name} ${profile.email} ${s.employee_code} ${s.designation}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }

      const rec = recordMap.get(`${s.id}:${dateStr}`);
      const workingDays: number[] = shift?.working_days ?? [1, 2, 3, 4, 5, 6];
      const staffLeaves = leavesByStaff.get(s.id) ?? [];
      const matchingLeave = staffLeaves.find(
        (lv) => dateStr >= lv.start_date && dateStr <= lv.end_date
      );

      let row: ReportRow;
      if (rec) {
        const resolved = resolveRecordDisplayStatus({
          recordStatus: rec.status as AttendanceStatus,
          attendanceDate: dateStr,
          checkInAt: rec.check_in_at,
          checkOutAt: rec.check_out_at,
          needsReview: rec.needs_review,
          todayIST,
        });
        row = {
          attendance_date: dateStr,
          staff_id: s.id,
          employee_code: s.employee_code,
          full_name: profile.full_name,
          email: profile.email,
          department_id: s.department_id,
          department_code: department?.code ?? "—",
          department_name: department?.name ?? "—",
          designation: s.designation,
          appointment_type: s.appointment_type,
          phone: s.phone,
          check_in_at: rec.check_in_at,
          check_out_at: rec.check_out_at,
          late_minutes: rec.late_minutes ?? 0,
          work_minutes: rec.work_minutes,
          status: resolved.displayStatus,
          needs_review: resolved.needsReview,
          source: rec.source,
          note: rec.notes ?? null,
        };
      } else if (holidayName) {
        row = {
          attendance_date: dateStr,
          staff_id: s.id,
          employee_code: s.employee_code,
          full_name: profile.full_name,
          email: profile.email,
          department_id: s.department_id,
          department_code: department?.code ?? "—",
          department_name: department?.name ?? "—",
          designation: s.designation,
          appointment_type: s.appointment_type,
          phone: s.phone,
          check_in_at: null,
          check_out_at: null,
          late_minutes: 0,
          work_minutes: null,
          status: "holiday",
          needs_review: false,
          source: "system",
          note: holidayName,
        };
      } else if (!workingDays.includes(getIsoWeekday(dateStr))) {
        row = {
          attendance_date: dateStr,
          staff_id: s.id,
          employee_code: s.employee_code,
          full_name: profile.full_name,
          email: profile.email,
          department_id: s.department_id,
          department_code: department?.code ?? "—",
          department_name: department?.name ?? "—",
          designation: s.designation,
          appointment_type: s.appointment_type,
          phone: s.phone,
          check_in_at: null,
          check_out_at: null,
          late_minutes: 0,
          work_minutes: null,
          status: "weekend",
          needs_review: false,
          source: "system",
          note: "Weekly Off",
        };
      } else if (matchingLeave) {
        row = {
          attendance_date: dateStr,
          staff_id: s.id,
          employee_code: s.employee_code,
          full_name: profile.full_name,
          email: profile.email,
          department_id: s.department_id,
          department_code: department?.code ?? "—",
          department_name: department?.name ?? "—",
          designation: s.designation,
          appointment_type: s.appointment_type,
          phone: s.phone,
          check_in_at: null,
          check_out_at: null,
          late_minutes: 0,
          work_minutes: null,
          status: "on_leave",
          needs_review: false,
          source: "leave_approval",
          note: matchingLeave.is_half_day
            ? `${matchingLeave.leave_type} (0.5d)`
            : matchingLeave.leave_type,
        };
      } else {
        row = {
          attendance_date: dateStr,
          staff_id: s.id,
          employee_code: s.employee_code,
          full_name: profile.full_name,
          email: profile.email,
          department_id: s.department_id,
          department_code: department?.code ?? "—",
          department_name: department?.name ?? "—",
          designation: s.designation,
          appointment_type: s.appointment_type,
          phone: s.phone,
          check_in_at: null,
          check_out_at: null,
          late_minutes: 0,
          work_minutes: null,
          status: "absent",
          needs_review: false,
          source: "system",
          note: dateStr === todayIST ? "No check-in yet" : null,
        };
      }

      if (filter.status && filter.status !== "all") {
        if (filter.status === "needs_review") {
          if (!row.needs_review) continue;
        } else if (row.status !== filter.status) {
          continue;
        }
      }

      rows.push(row);
    }
  }

  // Sort monthly reports newest date first, then employee code
  rows.sort((a, b) => {
    if (a.attendance_date !== b.attendance_date) {
      return b.attendance_date.localeCompare(a.attendance_date);
    }
    return a.employee_code.localeCompare(b.employee_code);
  });

  const summary = emptySummary();
  summary.total = rows.length;
  for (const r of rows) {
    summary[r.status] += 1;
    if (r.needs_review) summary.needs_review += 1;
  }

  return {
    collegeName: settings?.college_name ?? "Smart College Campus",
    mode,
    periodLabel,
    startDate,
    endDate,
    rows,
    summary,
  };
}
