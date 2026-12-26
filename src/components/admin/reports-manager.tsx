"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Columns3,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  Search,
} from "lucide-react";
import type { Department } from "@/types/database";
import type { GeneratedReport, ReportMode } from "@/lib/reports";
import { STATUS_META } from "@/lib/attendance";
import { formatDuration, formatISTDate, formatISTTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const OPTIONAL_COLUMNS = [
  { key: "employee_code", label: "Code" },
  { key: "department", label: "Department" },
  { key: "designation", label: "Designation" },
  { key: "appointment_type", label: "Type" },
  { key: "phone", label: "Phone" },
  { key: "late_minutes", label: "Late (m)" },
  { key: "work_duration", label: "Duration" },
] as const;

type OptionalKey = (typeof OPTIONAL_COLUMNS)[number]["key"];

export function ReportsManager({
  report,
  departments,
  initialFilters,
}: {
  report: GeneratedReport;
  departments: Department[];
  initialFilters: {
    mode: ReportMode;
    date: string;
    month: string;
    departmentId: string;
    status: string;
    search: string;
  };
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<ReportMode>(initialFilters.mode);
  const [date, setDate] = React.useState(initialFilters.date);
  const [month, setMonth] = React.useState(initialFilters.month);
  const [departmentId, setDepartmentId] = React.useState(initialFilters.departmentId);
  const [status, setStatus] = React.useState(initialFilters.status);
  const [search, setSearch] = React.useState(initialFilters.search);

  const [selectedCols, setSelectedCols] = React.useState<OptionalKey[]>([
    "employee_code",
    "department",
    "late_minutes",
    "work_duration",
  ]);
  const [showCols, setShowCols] = React.useState(false);

  function toggleCol(key: OptionalKey) {
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function buildParams(extra: Record<string, string> = {}) {
    const sp = new URLSearchParams();
    sp.set("mode", mode);
    if (mode === "daily") sp.set("date", date);
    else sp.set("month", month);
    if (departmentId !== "all") sp.set("departmentId", departmentId);
    if (status !== "all") sp.set("status", status);
    if (search.trim()) sp.set("search", search.trim());
    for (const [k, v] of Object.entries(extra)) {
      sp.set(k, v);
    }
    return sp.toString();
  }

  function applyFilters() {
    router.push(`/admin/reports?${buildParams()}`);
  }

  function resetFilters() {
    const today = new Date();
    const istParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(today);
    const y = istParts.find((p) => p.type === "year")?.value ?? "2026";
    const m = istParts.find((p) => p.type === "month")?.value ?? "01";
    const d = istParts.find((p) => p.type === "day")?.value ?? "01";
    const todayStr = `${y}-${m}-${d}`;
    const monthStr = `${y}-${m}`;

    setMode("daily");
    setDate(todayStr);
    setMonth(monthStr);
    setDepartmentId("all");
    setStatus("all");
    setSearch("");
    router.push(`/admin/reports?mode=daily&date=${todayStr}`);
  }

  const xlsxUrl = `/api/reports/export?${buildParams({
    format: "xlsx",
    cols: selectedCols.join(","),
  })}`;
  const pdfUrl = `/api/reports/export?${buildParams({
    format: "pdf",
    cols: selectedCols.join(","),
  })}`;

  const summary = report.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Reports"
        description={`Showing ${report.mode} report for ${report.periodLabel} (Asia/Kolkata). Missing check-outs are counted under Needs Review, never Present or Absent.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={xlsxUrl}>
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Excel (.xlsx)
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={pdfUrl}>
                <FileText className="h-4 w-4 text-rose-600" />
                PDF (.pdf)
              </a>
            </Button>
          </div>
        }
      />

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Present", value: summary.present, cls: "text-emerald-600 dark:text-emerald-400" },
          { label: "Late", value: summary.late, cls: "text-amber-600 dark:text-amber-400" },
          { label: "Half-Day", value: summary.half_day, cls: "text-amber-600 dark:text-amber-400" },
          { label: "Needs Review", value: summary.needs_review, cls: "text-orange-600 dark:text-orange-400" },
          { label: "Absent", value: summary.absent, cls: "text-destructive" },
          { label: "On Leave", value: summary.on_leave, cls: "text-primary" },
        ].map((card) => (
          <Card key={card.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <p className={`mt-1 text-2xl font-bold ${card.cls}`}>{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => setMode("daily")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === "daily" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground"
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => setMode("monthly")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === "monthly" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground"
                }`}
              >
                Monthly
              </button>
            </div>

            {mode === "daily" ? (
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-40"
              />
            ) : (
              <Input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-44"
              />
            )}

            <Select value={departmentId} onValueChange={setDepartmentId}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="late">Late</SelectItem>
                <SelectItem value="half_day">Half-Day</SelectItem>
                <SelectItem value="missing_checkout">Missing Check-Out</SelectItem>
                <SelectItem value="needs_review">Needs Review (All)</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="on_leave">On Leave</SelectItem>
                <SelectItem value="holiday">Holiday</SelectItem>
                <SelectItem value="weekend">Weekend</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, code, role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyFilters();
                }}
                className="pl-9"
              />
            </div>

            <Button size="sm" onClick={applyFilters}>
              <Filter className="h-3.5 w-3.5" />
              Apply
            </Button>
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowCols((prev) => !prev)}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
          </div>

          {showCols && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
              <span className="text-muted-foreground font-medium mr-1">
                Optional columns (also included in Excel/PDF export):
              </span>
              {OPTIONAL_COLUMNS.map((col) => {
                const active = selectedCols.includes(col.key);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleCol(col.key)}
                    className={`rounded-md border px-2.5 py-1 transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-input text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {col.label}
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Report Table */}
      {report.rows.length === 0 ? (
        <EmptyState
          icon={Download}
          title="No attendance rows match these filters"
          description="Try switching the date/month or clearing filters."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                {report.mode === "monthly" && <TableHead>Date</TableHead>}
                <TableHead>Staff Name</TableHead>
                {selectedCols.includes("employee_code") && <TableHead>Code</TableHead>}
                {selectedCols.includes("department") && <TableHead>Department</TableHead>}
                {selectedCols.includes("designation") && <TableHead>Designation</TableHead>}
                {selectedCols.includes("appointment_type") && <TableHead>Type</TableHead>}
                {selectedCols.includes("phone") && <TableHead>Phone</TableHead>}
                <TableHead>Check-In</TableHead>
                <TableHead>Check-Out</TableHead>
                {selectedCols.includes("late_minutes") && <TableHead>Late</TableHead>}
                {selectedCols.includes("work_duration") && <TableHead>Duration</TableHead>}
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.map((r) => {
                const meta = STATUS_META[r.status] ?? {
                  label: r.status,
                  variant: "secondary" as const,
                };
                return (
                  <TableRow key={`${r.staff_id}-${r.attendance_date}`}>
                    {report.mode === "monthly" && (
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatISTDate(`${r.attendance_date}T00:00:00+05:30`)}
                      </TableCell>
                    )}
                    <TableCell className="font-medium whitespace-nowrap">
                      {r.full_name}
                    </TableCell>
                    {selectedCols.includes("employee_code") && (
                      <TableCell className="font-mono text-xs">{r.employee_code}</TableCell>
                    )}
                    {selectedCols.includes("department") && (
                      <TableCell className="text-xs whitespace-nowrap">
                        {r.department_code} — {r.department_name}
                      </TableCell>
                    )}
                    {selectedCols.includes("designation") && (
                      <TableCell className="text-xs">{r.designation}</TableCell>
                    )}
                    {selectedCols.includes("appointment_type") && (
                      <TableCell className="text-xs capitalize">{r.appointment_type}</TableCell>
                    )}
                    {selectedCols.includes("phone") && (
                      <TableCell className="text-xs whitespace-nowrap">{r.phone ?? "—"}</TableCell>
                    )}
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {r.check_in_at ? formatISTTime(r.check_in_at) : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {r.check_out_at ? formatISTTime(r.check_out_at) : "—"}
                    </TableCell>
                    {selectedCols.includes("late_minutes") && (
                      <TableCell className="text-xs">
                        {r.late_minutes > 0 ? `${r.late_minutes}m` : "—"}
                      </TableCell>
                    )}
                    {selectedCols.includes("work_duration") && (
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDuration(r.work_minutes)}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={meta.variant} className="whitespace-nowrap">
                          {meta.label}
                        </Badge>
                        {r.needs_review && r.status !== "missing_checkout" && (
                          <span
                            title="Flagged for Admin review (< 4h shift)"
                            className="text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
