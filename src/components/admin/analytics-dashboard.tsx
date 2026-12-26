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
  Clock,
  Monitor,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import type { DashboardAnalytics } from "@/lib/analytics";
import { formatDuration, formatISTDate, formatISTDateTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function AnalyticsDashboard({ data }: { data: DashboardAnalytics }) {
  const { today, pending } = data;
  const totalPresentToday = today.present + today.checkedIn;
  const formattedToday = formatISTDate(`${data.todayDate}T00:00:00+05:30`);

  const kpiCards = [
    {
      label: "Present Today",
      value: totalPresentToday,
      sub:
        today.checkedIn > 0
          ? `${today.checkedIn} currently checked in`
          : `of ${today.activeStaff} active staff`,
      icon: UserCheck,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=present`,
    },
    {
      label: "Late Today",
      value: today.late,
      sub: "After grace period",
      icon: Clock,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=late`,
    },
    {
      label: "Absent Today",
      value: today.absent,
      sub: today.isHoliday ? `Holiday: ${today.holidayName}` : "No check-in yet",
      icon: UserX,
      color: "text-destructive",
      bg: "bg-destructive/10",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=absent`,
    },
    {
      label: "Half-Day Today",
      value: today.halfDay,
      sub: "Late arrival or < 7h work",
      icon: TrendingUp,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=half_day`,
    },
    {
      label: "On Leave Today",
      value: today.onLeave,
      sub: "Approved leave",
      icon: CalendarCheck,
      color: "text-primary",
      bg: "bg-primary/10",
      href: `/admin/reports?mode=daily&date=${data.todayDate}&status=on_leave`,
    },
    {
      label: "Needs Review",
      value: today.needsReviewTotal,
      sub: "Missing out / < 4h shifts",
      icon: AlertTriangle,
      color: "text-orange-600 dark:text-orange-400",
      bg: "bg-orange-500/10",
      href: "/admin/corrections?tab=review",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard & Analytics"
        description={`${data.collegeName} · ${formattedToday} (Asia/Kolkata). Missing check-outs stay in Needs Review, never Present or Absent.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/reports">View Reports</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/admin/staff">
                <Users className="h-4 w-4" />
                Staff
              </Link>
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group">
              <Card className="h-full transition-colors hover:border-primary/40 hover:bg-accent/20">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      {card.label}
                    </span>
                    <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.bg} ${card.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{card.sub}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Pending Action Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/leaves">
          <Card className="transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">Pending Leaves</p>
                <p className="text-lg font-bold">{pending.leaves}</p>
              </div>
              <CalendarCheck className="h-5 w-5 text-primary" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/corrections?tab=requests">
          <Card className="transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">Pending Corrections</p>
                <p className="text-lg font-bold">{pending.corrections}</p>
              </div>
              <ClipboardCheck className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/corrections?tab=review">
          <Card className="transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">Flagged Records</p>
                <p className="text-lg font-bold">{pending.needsReview}</p>
              </div>
              <AlertTriangle className="h-5 w-5 text-orange-600 dark:text-orange-400" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/kiosks">
          <Card className="transition-colors hover:border-primary/40">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">Kiosks Online</p>
                <p className="text-lg font-bold">
                  {pending.onlineKiosks} / {pending.totalKiosks}
                </p>
              </div>
              <Monitor className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 30-Day Trend */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">30-Day Attendance Trend</CardTitle>
            <CardDescription>
              Daily count of present, late, half-day, and absent staff across the last 30 days.
            </CardDescription>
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
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="saLate" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="saAbsent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={4} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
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
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Department Comparison</CardTitle>
            <CardDescription>
              Attendance rate (%) over the last 30 days (half-day = 0.5).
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
                  margin={{ top: 4, right: 20, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <YAxis type="category" dataKey="code" tick={{ fontSize: 11 }} width={64} />
                  <Tooltip
                    formatter={(val) => [`${val}%`, "Attendance"]}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="attendancePct" fill="#2563eb" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Frequent Late Arrivals + Recent Scan Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">Frequent Late Arrivals</CardTitle>
              <CardDescription>{data.monthLabel} — top late check-ins</CardDescription>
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
                    <TableHead>Staff Member</TableHead>
                    <TableHead>Dept</TableHead>
                    <TableHead className="text-right">Late Days</TableHead>
                    <TableHead className="text-right">Total Late</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.frequentLate.map((item) => (
                    <TableRow key={item.staffId}>
                      <TableCell>
                        <p className="font-medium text-sm">{item.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {item.employeeCode}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">{item.departmentCode}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant="warning">{item.lateCount}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium text-muted-foreground">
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
            <CardTitle className="text-base">Recent Scan Activity</CardTitle>
            <CardDescription>
              Latest accepted and rejected QR scans (security log).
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
              <ul className="space-y-2.5">
                {data.recentScans.map((scan) => {
                  const ok = scan.outcome === "ok";
                  return (
                    <li
                      key={scan.id}
                      className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{scan.staffName}</p>
                        <p className="text-muted-foreground">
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
    </div>
  );
}
