import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayISTDateString } from "@/lib/time";
import {
  currentISTMonth,
  getIsoWeekday,
  resolveRecordDisplayStatus,
} from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export interface TrendPoint {
  date: string;
  label: string;
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  needsReview: number;
}

export interface DepartmentComparisonPoint {
  code: string;
  name: string;
  attendancePct: number;
  presentEquivalent: number;
  workingTotal: number;
  staffCount: number;
}

export interface FrequentLateItem {
  staffId: string;
  name: string;
  employeeCode: string;
  departmentCode: string;
  lateCount: number;
  totalLateMinutes: number;
}

export interface RecentScanItem {
  id: string;
  staffName: string;
  action: string;
  outcome: string;
  distanceM: number | null;
  scannedAt: string;
}

export interface DashboardAnalytics {
  collegeName: string;
  todayDate: string;
  monthLabel: string;
  today: {
    activeStaff: number;
    present: number;
    late: number;
    halfDay: number;
    checkedIn: number;
    absent: number;
    onLeave: number;
    needsReviewTotal: number;
    isHoliday: boolean;
    holidayName: string | null;
  };
  pending: {
    leaves: number;
    corrections: number;
    needsReview: number;
    onlineKiosks: number;
    totalKiosks: number;
  };
  trend: TrendPoint[];
  departments: DepartmentComparisonPoint[];
  frequentLate: FrequentLateItem[];
  recentScans: RecentScanItem[];
}

function addDaysUTC(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function shortDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export async function getDashboardAnalytics(): Promise<DashboardAnalytics> {
  const admin = createAdminClient();
  const todayDate = todayISTDateString();
  const currentMonth = currentISTMonth();
  const start30 = addDaysUTC(todayDate, -29);
  const monthStart = `${currentMonth}-01`;
  const rangeStart = start30 < monthStart ? start30 : monthStart;

  const [y, m] = currentMonth.split("-").map(Number);
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));

  const [
    { data: settings },
    { data: staffRows },
    { data: recordRows },
    { data: holidayRows },
    { data: leaveRows },
    { count: pendingLeaves },
    { count: pendingCorrections },
    { data: kioskRows },
    { data: scanRows },
    { data: flaggedRows },
  ] = await Promise.all([
    admin.from("campus_settings").select("college_name").eq("id", 1).maybeSingle(),
    admin
      .from("staff_profiles")
      .select(
        `
        id, employee_code, department_id, joined_on, left_on,
        profile:profiles!inner (full_name, is_active),
        department:departments (id, code, name),
        shift:shifts (working_days)
      `
      ),
    admin
      .from("attendance_records")
      .select("id, staff_id, attendance_date, check_in_at, check_out_at, status, late_minutes, needs_review")
      .gte("attendance_date", rangeStart)
      .lte("attendance_date", todayDate),
    admin
      .from("holidays")
      .select("holiday_date, name")
      .gte("holiday_date", rangeStart)
      .lte("holiday_date", todayDate),
    admin
      .from("leave_requests")
      .select("staff_id, start_date, end_date")
      .eq("status", "approved")
      .lte("start_date", todayDate)
      .gte("end_date", rangeStart),
    admin
      .from("leave_requests")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending"),
    admin
      .from("attendance_corrections")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending"),
    admin.from("kiosks").select("id, is_active, last_heartbeat_at"),
    admin
      .from("attendance_scan_events")
      .select(
        "id, action, outcome, distance_m, scanned_at, staff:staff_profiles(profile:profiles(full_name))"
      )
      .order("scanned_at", { ascending: false })
      .limit(8),
    admin
      .from("attendance_records")
      .select("id")
      .or(
        `needs_review.eq.true,and(check_in_at.not.is.null,check_out_at.is.null,attendance_date.lt.${todayDate})`
      ),
  ]);

  const holidayMap = new Map((holidayRows ?? []).map((h) => [h.holiday_date, h.name]));
  const recordMap = new Map(
    (recordRows ?? []).map((r) => [`${r.staff_id}:${r.attendance_date}`, r])
  );

  const leavesByStaff = new Map<string, Array<{ start_date: string; end_date: string }>>();
  for (const lv of leaveRows ?? []) {
    const arr = leavesByStaff.get(lv.staff_id) ?? [];
    arr.push(lv);
    leavesByStaff.set(lv.staff_id, arr);
  }

  const normalizedStaff = (staffRows ?? []).map((s) => {
    const profile = Array.isArray(s.profile) ? s.profile[0] : s.profile;
    const dept = Array.isArray(s.department) ? s.department[0] : s.department;
    const shift = Array.isArray(s.shift) ? s.shift[0] : s.shift;
    return {
      id: s.id,
      employeeCode: s.employee_code,
      fullName: profile?.full_name ?? "Unknown",
      isActive: Boolean(profile?.is_active),
      joinedOn: s.joined_on,
      leftOn: s.left_on,
      departmentId: s.department_id,
      departmentCode: dept?.code ?? "—",
      departmentName: dept?.name ?? "—",
      workingDays: (shift?.working_days as number[] | undefined) ?? [1, 2, 3, 4, 5, 6],
    };
  });

  // Build 30-day trend + department comparison accumulators
  const trend: TrendPoint[] = [];
  const deptAcc = new Map<
    string,
    { code: string; name: string; presentEq: number; workingTotal: number; staffIds: Set<string> }
  >();

  let todayPresent = 0;
  let todayLate = 0;
  let todayHalfDay = 0;
  let todayCheckedIn = 0;
  let todayAbsent = 0;
  let todayOnLeave = 0;

  for (let i = 0; i < 30; i++) {
    const dateStr = addDaysUTC(start30, i);
    const holidayName = holidayMap.get(dateStr) ?? null;
    const isoDay = getIsoWeekday(dateStr);

    let pCount = 0;
    let lCount = 0;
    let hCount = 0;
    let aCount = 0;
    let rCount = 0;

    for (const st of normalizedStaff) {
      if (dateStr < st.joinedOn) continue;
      if (st.leftOn && dateStr > st.leftOn) continue;

      const rec = recordMap.get(`${st.id}:${dateStr}`);
      const isWorkingDay = !holidayName && st.workingDays.includes(isoDay);
      const onLeave = (leavesByStaff.get(st.id) ?? []).some(
        (lv) => dateStr >= lv.start_date && dateStr <= lv.end_date
      );

      let status: AttendanceStatus | "checked_in" | null = null;
      let isReview = false;

      if (rec) {
        const resolved = resolveRecordDisplayStatus({
          recordStatus: rec.status as AttendanceStatus,
          attendanceDate: dateStr,
          checkInAt: rec.check_in_at,
          checkOutAt: rec.check_out_at,
          needsReview: rec.needs_review,
          todayIST: todayDate,
        });
        status = resolved.displayStatus;
        isReview = resolved.needsReview;
      } else if (isWorkingDay) {
        status = onLeave ? "on_leave" : "absent";
      }

      if (!status) continue;

      if (status === "present") pCount++;
      else if (status === "late") lCount++;
      else if (status === "half_day") hCount++;
      else if (status === "checked_in") pCount++;
      else if (status === "absent") aCount++;
      if (isReview || status === "missing_checkout") rCount++;

      // Today KPI counts (missing_checkout is excluded from present/absent!)
      if (dateStr === todayDate) {
        if (status === "present") todayPresent++;
        else if (status === "late") todayLate++;
        else if (status === "half_day") todayHalfDay++;
        else if (status === "checked_in") todayCheckedIn++;
        else if (status === "on_leave") todayOnLeave++;
        else if (status === "absent") todayAbsent++;
      }

      // Department comparison (exclude today's still-in-progress absent & exclude needs_review missing_checkout from denominator)
      if (isWorkingDay && status !== "on_leave" && status !== "missing_checkout") {
        if (dateStr === todayDate && status === "absent") continue;
        const entry = deptAcc.get(st.departmentId) ?? {
          code: st.departmentCode,
          name: st.departmentName,
          presentEq: 0,
          workingTotal: 0,
          staffIds: new Set<string>(),
        };
        entry.workingTotal += 1;
        entry.staffIds.add(st.id);
        if (status === "present" || status === "late" || status === "checked_in") {
          entry.presentEq += 1;
        } else if (status === "half_day") {
          entry.presentEq += 0.5;
        }
        deptAcc.set(st.departmentId, entry);
      }
    }

    trend.push({
      date: dateStr,
      label: shortDateLabel(dateStr),
      present: pCount,
      late: lCount,
      halfDay: hCount,
      absent: aCount,
      needsReview: rCount,
    });
  }

  const departments: DepartmentComparisonPoint[] = [...deptAcc.values()]
    .map((d) => ({
      code: d.code,
      name: d.name,
      attendancePct:
        d.workingTotal > 0 ? Math.round((d.presentEq / d.workingTotal) * 100) : 0,
      presentEquivalent: d.presentEq,
      workingTotal: d.workingTotal,
      staffCount: d.staffIds.size,
    }))
    .sort((a, b) => b.attendancePct - a.attendancePct);

  // Frequent late arrivals (current IST month)
  const lateAcc = new Map<
    string,
    { name: string; employeeCode: string; departmentCode: string; count: number; minutes: number }
  >();
  const staffById = new Map(normalizedStaff.map((s) => [s.id, s]));

  for (const r of recordRows ?? []) {
    if (r.attendance_date < monthStart || r.attendance_date > todayDate) continue;
    if ((r.late_minutes ?? 0) <= 0) continue;
    if (r.status !== "late" && r.status !== "half_day") continue;
    const st = staffById.get(r.staff_id);
    if (!st) continue;
    const prev = lateAcc.get(r.staff_id) ?? {
      name: st.fullName,
      employeeCode: st.employeeCode,
      departmentCode: st.departmentCode,
      count: 0,
      minutes: 0,
    };
    prev.count += 1;
    prev.minutes += r.late_minutes;
    lateAcc.set(r.staff_id, prev);
  }

  const frequentLate: FrequentLateItem[] = [...lateAcc.entries()]
    .map(([staffId, v]) => ({
      staffId,
      name: v.name,
      employeeCode: v.employeeCode,
      departmentCode: v.departmentCode,
      lateCount: v.count,
      totalLateMinutes: v.minutes,
    }))
    .sort((a, b) =>
      b.lateCount !== a.lateCount
        ? b.lateCount - a.lateCount
        : b.totalLateMinutes - a.totalLateMinutes
    )
    .slice(0, 6);

  const nowMs = Date.now();
  const activeKiosks = (kioskRows ?? []).filter((k) => k.is_active);
  const onlineKiosks = activeKiosks.filter(
    (k) =>
      k.last_heartbeat_at &&
      nowMs - new Date(k.last_heartbeat_at).getTime() < 2 * 60 * 1000
  ).length;

  const recentScans: RecentScanItem[] = (scanRows ?? []).map((row) => {
    const staff = Array.isArray(row.staff) ? row.staff[0] : row.staff;
    const prof = staff?.profile
      ? Array.isArray(staff.profile)
        ? staff.profile[0]
        : staff.profile
      : null;
    return {
      id: row.id,
      staffName: prof?.full_name ?? "Unknown",
      action: row.action,
      outcome: row.outcome,
      distanceM: row.distance_m,
      scannedAt: row.scanned_at,
    };
  });

  const todayHolidayName = holidayMap.get(todayDate) ?? null;

  return {
    collegeName: settings?.college_name ?? "Smart College Campus",
    todayDate,
    monthLabel,
    today: {
      activeStaff: normalizedStaff.filter((s) => s.isActive).length,
      present: todayPresent,
      late: todayLate,
      halfDay: todayHalfDay,
      checkedIn: todayCheckedIn,
      absent: todayAbsent,
      onLeave: todayOnLeave,
      needsReviewTotal: flaggedRows?.length ?? 0,
      isHoliday: Boolean(todayHolidayName),
      holidayName: todayHolidayName,
    },
    pending: {
      leaves: pendingLeaves ?? 0,
      corrections: pendingCorrections ?? 0,
      needsReview: flaggedRows?.length ?? 0,
      onlineKiosks,
      totalKiosks: activeKiosks.length,
    },
    trend,
    departments,
    frequentLate,
    recentScans,
  };
}
