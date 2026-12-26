"use client";

import * as React from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Monitor,
  ShieldAlert,
  Users,
} from "lucide-react";
import type { DashboardAnalytics } from "@/lib/analytics";
import { formatDuration, formatISTDate, formatISTDateTime } from "@/lib/time";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TodayTimeline } from "@/components/attendance/today-timeline";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ShiftOverview {
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
}

export function AnalyticsDashboard({
  data,
  defaultShift,
  nowIso,
}: {
  data: DashboardAnalytics;
  defaultShift: ShiftOverview | null;
  nowIso: string;
}) {
  const { today, pending } = data;
  const totalPresentToday = today.present + today.checkedIn;
  const attendedBase = Math.max(1, today.activeStaff);
  const presentPct = Math.min(
    100,
    Math.round(((totalPresentToday + today.late + today.halfDay) / attendedBase) * 100)
  );
  const formattedToday = formatISTDate(`${data.todayDate}T00:00:00+05:30`);

  const segments = [
    {
      label: "Present",
      count: totalPresentToday,
      color: "bg-emerald-500 dark:bg-emerald-400",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=present`,
    },
    {
      label: "Late",
      count: today.late,
      color: "bg-amber-500 dark:bg-amber-400",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=late`,
    },
    {
      label: "Half-Day",
      count: today.halfDay,
      color: "bg-amber-300 dark:bg-amber-600",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=half_day`,
    },
    {
      label: "On Leave",
      count: today.onLeave,
      color: "bg-primary",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=on_leave`,
    },
    {
      label: "Absent",
      count: today.absent,
      color: "bg-rose-500 dark:bg-rose-400",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=absent`,
    },
  ];
  const segmentSum = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.count, 0)
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">
            {formattedToday} · Asia/Kolkata (IST)
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Today on campus</h1>
          <p className="text-sm text-muted-foreground">
            {data.collegeName} — calm snapshot of staff attendance, pending reviews, and monthly trends.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/reports">Reports</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/staff">
              <Users className="h-4 w-4" />
              Staff
            </Link>
          </Button>
        </div>
      </div>

      {/* LAYER 1: Today's Summary (Asymmetric hero layout) */}
      <section aria-label="Today's summary" className="grid gap-5 lg:grid-cols-12">
        {/* Main Focal Hero Card */}
        <Card className="lg:col-span-8">
          <CardContent className="p-6 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Attendance today
                </p>
                <div className="flex items-baseline gap-3">
                  <span className="text-5xl font-extrabold tracking-tight tabular-nums">
                    {totalPresentToday}
                  </span>
                  <span className="text-lg font-medium text-muted-foreground tabular-nums">
                    / {today.activeStaff} active staff
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {today.isHoliday
                    ? `Holiday today: ${today.holidayName}`
                    : today.checkedIn > 0
                      ? `${today.checkedIn} currently checked in on campus`
                      : "Waiting for morning check-ins"}
                </p>
              </div>
              <Badge variant="success" className="text-xs px-3 py-1">
                {presentPct}% Present
              </Badge>
            </div>

            {/* Proportional horizontal bar */}
            <div className="space-y-2.5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                {segments.map((seg) =>
                  seg.count > 0 ? (
                    <div
                      key={seg.label}
                      className={`${seg.color} h-full transition-all`}
                      style={{ width: `${(seg.count / segmentSum) * 100}%` }}
                      title={`${seg.label}: ${seg.count}`}
                    />
                  ) : null
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
                {segments.map((seg) => (
                  <Link
                    key={seg.label}
                    href={seg.href}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${seg.color}`} />
                    <span>{seg.label}</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {seg.count}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Signature Shift Window Timeline */}
            {defaultShift && (
              <div className="border-t pt-5">
                <TodayTimeline
                  shiftStart={defaultShift.start_time}
                  shiftEnd={defaultShift.end_time}
                  graceMinutes={defaultShift.grace_minutes}
                  nowIso={nowIso}
                  compact
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Secondary Companion Breakdown */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Today&apos;s breakdown</CardTitle>
            <CardDescription>Click any row to open filtered reports.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y pt-1">
            {[
              {
                label: "Late arrivals",
                value: today.late,
                badge: today.late > 0 ? ("warning" as const) : ("secondary" as const),
                href: `/admin/reports?mode=daily&date=${data.todayDate}&status=late`,
              },
              {
                label: "Half-day",
                value: today.halfDay,
                badge: today.halfDay > 0 ? ("warning" as const) : ("secondary" as const),
                href: `/admin/reports?mode=daily&date=${data.todayDate}&status=half_day`,
              },
              {
                label: "On approved leave",
                value: today.onLeave,
                badge: "secondary" as const,
                href: `/admin/reports?mode=daily&date=${data.todayDate}&status=on_leave`,
              },
              {
                label: "Absent so far",
                value: today.absent,
                badge: today.absent > 0 ? ("destructive" as const) : ("secondary" as const),
                href: `/admin/reports?mode=daily&date=${data.todayDate}&status=absent`,
              },
              {
                label: "Needs review (all days)",
                value: today.needsReviewTotal,
                badge:
                  today.needsReviewTotal > 0 ? ("warning" as const) : ("secondary" as const),
                href: "/admin/corrections?tab=review",
              },
            ].map((row) => (
              <Link
                key={row.label}
                href={row.href}
                className="flex items-center justify-between py-3.5 text-sm hover:opacity-80 transition-opacity"
              >
                <span className="text-muted-foreground">{row.label}</span>
                <div className="flex items-center gap-2">
                  <Badge variant={row.badge} className="tabular-nums">
                    {row.value}
                  </Badge>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* LAYER 2: What Needs Action */}
      <section aria-label="Needs action" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Needs your action
          </h2>
          <Link
            href="/admin/kiosks"
            className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:border-primary/40 transition-colors"
          >
            <Monitor className="h-3.5 w-3.5 text-primary" />
            <span>
              Kiosks online:{" "}
              <strong className="tabular-nums">
                {pending.onlineKiosks} / {pending.totalKiosks}
              </strong>
            </span>
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Link href="/admin/leaves" className="group">
            <Card className="h-full transition-colors hover:border-primary/50">
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Leave requests
                  </p>
                  <p className="text-3xl font-bold tabular-nums">{pending.leaves}</p>
                  <p className="text-xs text-muted-foreground">Waiting for approval</p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
                  <CalendarCheck className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/corrections?tab=requests" className="group">
            <Card className="h-full transition-colors hover:border-primary/50">
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Correction requests
                  </p>
                  <p className="text-3xl font-bold tabular-nums">{pending.corrections}</p>
                  <p className="text-xs text-muted-foreground">Missed or edited punches</p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/corrections?tab=review" className="group">
            <Card
              className={
                pending.needsReview > 0
                  ? "h-full border-[#FCD34D]/70 dark:border-[#644F23] transition-colors hover:border-amber-500"
                  : "h-full transition-colors hover:border-primary/50"
              }
            >
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Flagged attendance
                  </p>
                  <p className="text-3xl font-bold tabular-nums">{pending.needsReview}</p>
                  <p className="text-xs text-muted-foreground">
                    Missing out or &lt; 4h shifts
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-status-warning-bg text-status-warning">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      </section>

      {/* LAYER 3: Insights & Trends */}
      <section aria-label="Attendance insights" className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-12">
          {/* 30-Day Trend */}
          <Card className="lg:col-span-8">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-base">30-day attendance trend</CardTitle>
                <CardDescription>
                  Daily count of present, late, and absent staff.
                </CardDescription>
              </div>
              {/* Clear inline legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                  Late
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 dark:bg-rose-400" />
                  Absent
                </span>
              </div>
            </CardHeader>
            <CardContent className="h-72">
              {data.trend.every((p) => p.present + p.late + p.halfDay + p.absent === 0) ? (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  No attendance data yet. Scan QR codes or run supabase/seed_demo.sql to preview.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="saPresent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="saLate" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.26} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="saAbsent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={4} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "var(--foreground)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="present"
                      name="Present"
                      stroke="#10b981"
                      fill="url(#saPresent)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="late"
                      name="Late"
                      stroke="#f59e0b"
                      fill="url(#saLate)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="absent"
                      name="Absent"
                      stroke="#ef4444"
                      fill="url(#saAbsent)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Department Comparison */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-base">By department</CardTitle>
              <CardDescription>
                30-day attendance rate (half-day = 0.5).
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              {data.departments.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground text-center px-4">
                  No department attendance history yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.departments}
                    layout="vertical"
                    margin={{ top: 4, right: 18, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <YAxis type="category" dataKey="code" tick={{ fontSize: 11 }} width={68} />
                    <Tooltip
                      formatter={(val) => [`${val}%`, "Attendance"]}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "var(--foreground)",
                      }}
                    />
                    <Bar dataKey="attendancePct" fill="var(--primary)" radius={[0, 8, 8, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bottom 2-column Activity & Punctuality */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base">Frequent late arrivals</CardTitle>
                <CardDescription>{data.monthLabel}</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/reports?mode=monthly&status=late">
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {data.frequentLate.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={CheckCircle2}
                    title="Great punctuality!"
                    description="No late arrivals recorded yet this month."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff</TableHead>
                      <TableHead>Dept</TableHead>
                      <TableHead className="text-right">Days</TableHead>
                      <TableHead className="text-right">Total late</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.frequentLate.map((item) => (
                      <TableRow key={item.staffId}>
                        <TableCell>
                          <p className="font-semibold text-sm">{item.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">
                            {item.employeeCode}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[11px]">
                            {item.departmentCode}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="warning" className="tabular-nums">
                            {item.lateCount} late
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium text-muted-foreground tabular-nums">
                          {formatDuration(item.totalLateMinutes)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Recent scan activity</CardTitle>
              <CardDescription>
                Latest accepted and rejected QR check-ins.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.recentScans.length === 0 ? (
                <EmptyState
                  icon={ShieldAlert}
                  title="No scan attempts yet"
                  description="Successful and blocked QR scans will appear here live."
                />
              ) : (
                <ul className="divide-y">
                  {data.recentScans.map((scan) => {
                    const ok = scan.outcome === "ok";
                    return (
                      <li
                        key={scan.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{scan.staffName}</p>
                          <p className="text-muted-foreground tabular-nums">
                            {formatISTDateTime(scan.scannedAt)}
                            {scan.distanceM !== null ? ` · ${scan.distanceM} m` : ""}
                          </p>
                        </div>
                        <Badge
                          variant={ok ? "success" : "destructive"}
                          className="shrink-0 capitalize"
                        >
                          {ok ? scan.action.replace("_", " ") : scan.outcome.replaceAll("_", " ")}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
