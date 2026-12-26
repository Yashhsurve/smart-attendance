import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { requireApiUser } from "@/lib/auth";
import { generateAttendanceReport, type ReportRow } from "@/lib/reports";
import { STATUS_META } from "@/lib/attendance";
import { formatDuration, formatISTDate, formatISTTime } from "@/lib/time";

interface ColumnDef {
  key: string;
  header: string;
  value: (r: ReportRow) => string;
  width: number;
}

const ALL_COLUMNS: Record<string, ColumnDef> = {
  date: {
    key: "date",
    header: "Date",
    width: 14,
    value: (r) => formatISTDate(`${r.attendance_date}T00:00:00+05:30`),
  },
  name: { key: "name", header: "Staff Name", width: 22, value: (r) => r.full_name },
  employee_code: {
    key: "employee_code",
    header: "Code",
    width: 12,
    value: (r) => r.employee_code,
  },
  department: {
    key: "department",
    header: "Department",
    width: 20,
    value: (r) => `${r.department_code} - ${r.department_name}`,
  },
  designation: {
    key: "designation",
    header: "Designation",
    width: 16,
    value: (r) => r.designation,
  },
  appointment_type: {
    key: "appointment_type",
    header: "Type",
    width: 13,
    value: (r) => r.appointment_type,
  },
  phone: { key: "phone", header: "Phone", width: 15, value: (r) => r.phone ?? "—" },
  check_in: {
    key: "check_in",
    header: "Check-In",
    width: 12,
    value: (r) => (r.check_in_at ? formatISTTime(r.check_in_at) : "—"),
  },
  check_out: {
    key: "check_out",
    header: "Check-Out",
    width: 12,
    value: (r) => (r.check_out_at ? formatISTTime(r.check_out_at) : "—"),
  },
  late_minutes: {
    key: "late_minutes",
    header: "Late (m)",
    width: 10,
    value: (r) => (r.late_minutes > 0 ? String(r.late_minutes) : "0"),
  },
  work_duration: {
    key: "work_duration",
    header: "Duration",
    width: 12,
    value: (r) => formatDuration(r.work_minutes),
  },
  status: {
    key: "status",
    header: "Status",
    width: 18,
    value: (r) => {
      const label = STATUS_META[r.status]?.label ?? r.status;
      return r.needs_review && r.status !== "missing_checkout"
        ? `${label} (Review)`
        : label;
    },
  },
};

export async function GET(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
  const mode = searchParams.get("mode") === "monthly" ? "monthly" : "daily";
  const date = searchParams.get("date") ?? undefined;
  const month = searchParams.get("month") ?? undefined;
  const departmentId = searchParams.get("departmentId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const search = searchParams.get("search") ?? undefined;
  const colsParam = searchParams.get("cols");

  const requestedCols = colsParam
    ? colsParam.split(",").map((c) => c.trim()).filter((c) => ALL_COLUMNS[c])
    : [];

  const activeColKeys = [
    ...(mode === "monthly" ? ["date"] : []),
    "name",
    ...requestedCols.filter((k) => !["date", "name", "check_in", "check_out", "status"].includes(k)),
    "check_in",
    "check_out",
    "status",
  ];

  const columns = activeColKeys.map((k) => ALL_COLUMNS[k]);

  const report = await generateAttendanceReport({
    mode,
    date,
    month,
    departmentId,
    status,
    search,
  });

  const safeSlug = report.mode === "monthly" ? (month ?? report.startDate.slice(0, 7)) : report.startDate;
  const fileBase = `attendance-${report.mode}-${safeSlug}`;

  if (format === "pdf") {
    const doc = new jsPDF({
      orientation: columns.length > 6 ? "landscape" : "portrait",
      unit: "pt",
      format: "a4",
    });

    doc.setFontSize(15);
    doc.text(`${report.collegeName} — Attendance Report`, 40, 42);
    doc.setFontSize(10);
    doc.setTextColor(90);
    doc.text(
      `Period: ${report.periodLabel} (${report.mode.toUpperCase()}) · Timezone: Asia/Kolkata (IST)`,
      40,
      58
    );
    doc.text(
      `Present: ${report.summary.present}   Late: ${report.summary.late}   Half-Day: ${report.summary.half_day}   Needs Review: ${report.summary.needs_review}   Absent: ${report.summary.absent}   On Leave: ${report.summary.on_leave}`,
      40,
      74
    );

    autoTable(doc, {
      startY: 88,
      head: [columns.map((c) => c.header)],
      body: report.rows.map((r) => columns.map((c) => c.value(r))),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    const pdfBytes = Buffer.from(doc.output("arraybuffer"));
    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Excel (.xlsx) export using exceljs
  const wb = new ExcelJS.Workbook();
  wb.creator = report.collegeName;
  wb.created = new Date();
  const ws = wb.addWorksheet("Attendance Report");

  ws.mergeCells(1, 1, 1, columns.length);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `${report.collegeName} — Attendance Report (${report.periodLabel})`;
  titleCell.font = { bold: true, size: 14, color: { argb: "FF0F172A" } };

  ws.mergeCells(2, 1, 2, columns.length);
  const sumCell = ws.getCell(2, 1);
  sumCell.value = `Mode: ${report.mode.toUpperCase()} | IST | Present: ${report.summary.present} | Late: ${report.summary.late} | Half-Day: ${report.summary.half_day} | Needs Review: ${report.summary.needs_review} | Absent: ${report.summary.absent} | On Leave: ${report.summary.on_leave}`;
  sumCell.font = { size: 10, color: { argb: "FF475569" } };

  ws.addRow([]);

  const headerRow = ws.addRow(columns.map((c) => c.header));
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2563EB" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  columns.forEach((col, i) => {
    ws.getColumn(i + 1).width = col.width;
  });

  for (const r of report.rows) {
    ws.addRow(columns.map((c) => c.value(r)));
  }

  ws.views = [{ state: "frozen", ySplit: 4 }];

  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileBase}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
