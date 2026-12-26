"use client";

import * as React from "react";
import { Eye, History, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatISTDate, formatISTDateTime, formatISTTime } from "@/lib/time";

export interface AuditLogItem {
  id: string;
  action: string;
  target_date: string;
  reason: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown>;
  created_at: string;
  actor_name: string;
  staff_name: string;
  employee_code: string;
}

const ACTION_LABELS: Record<string, { label: string; variant: "default" | "success" | "destructive" | "warning" | "secondary" }> = {
  manual_create: { label: "Manual Create", variant: "default" },
  manual_update: { label: "Manual Edit", variant: "warning" },
  correction_approved: { label: "Correction Approved", variant: "success" },
  correction_rejected: { label: "Correction Rejected", variant: "destructive" },
  leave_approved: { label: "Leave Approved", variant: "success" },
  leave_rejected: { label: "Leave Rejected", variant: "destructive" },
  leave_override: { label: "Leave Override", variant: "secondary" },
};

function summarizeSnapshot(values: Record<string, unknown> | null): string {
  if (!values) return "None (new record)";
  const parts: string[] = [];
  if (typeof values.status === "string") parts.push(`Status: ${values.status}`);
  if (typeof values.check_in_at === "string") {
    parts.push(`In: ${formatISTTime(values.check_in_at)}`);
  }
  if (typeof values.check_out_at === "string") {
    parts.push(`Out: ${formatISTTime(values.check_out_at)}`);
  }
  if (typeof values.work_minutes === "number") {
    parts.push(`Work: ${values.work_minutes}m`);
  }
  return parts.length > 0 ? parts.join(" · ") : "View JSON";
}

export function AuditLogsView({ initialLogs }: { initialLogs: AuditLogItem[] }) {
  const [search, setSearch] = React.useState("");
  const [actionFilter, setActionFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<AuditLogItem | null>(null);

  const filtered = initialLogs.filter((log) => {
    const matchesAction = actionFilter === "all" || log.action === actionFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      log.staff_name.toLowerCase().includes(q) ||
      log.employee_code.toLowerCase().includes(q) ||
      log.actor_name.toLowerCase().includes(q) ||
      log.reason.toLowerCase().includes(q);
    return matchesAction && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Read-only, immutable history of every manual edit, correction approval, and leave decision (who, when, old value, new value, reason)."
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search staff, admin, or reason..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={actionFilter} onValueChange={setActionFilter}>
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Actions</SelectItem>
            <SelectItem value="manual_create">Manual Create</SelectItem>
            <SelectItem value="manual_update">Manual Edit</SelectItem>
            <SelectItem value="correction_approved">Correction Approved</SelectItem>
            <SelectItem value="correction_rejected">Correction Rejected</SelectItem>
            <SelectItem value="leave_approved">Leave Approved</SelectItem>
            <SelectItem value="leave_rejected">Leave Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit log entries yet"
          description="Every manual attendance edit and approval decision is recorded here automatically and cannot be deleted."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When (IST)</TableHead>
                <TableHead>Who (Admin)</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Staff / Date</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((log) => {
                const meta = ACTION_LABELS[log.action] ?? {
                  label: log.action,
                  variant: "secondary" as const,
                };
                return (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatISTDateTime(log.created_at)}
                    </TableCell>
                    <TableCell className="font-medium text-sm">{log.actor_name}</TableCell>
                    <TableCell>
                      <Badge variant={meta.variant} className="whitespace-nowrap">
                        {meta.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{log.staff_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {log.employee_code} ·{" "}
                        {formatISTDate(`${log.target_date}T00:00:00+05:30`)}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px]">
                      <div className="truncate">
                        Old: {summarizeSnapshot(log.old_values)}
                      </div>
                      <div className="truncate text-foreground font-medium">
                        New: {summarizeSnapshot(log.new_values)}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-sm" title={log.reason}>
                      {log.reason}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelected(log)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Audit Log Details</DialogTitle>
            <DialogDescription>
              {selected
                ? `${selected.actor_name} · ${formatISTDateTime(selected.created_at)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 text-xs">
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="font-semibold text-foreground">Reason</p>
                <p className="mt-1 text-muted-foreground">{selected.reason}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold">Old Value</p>
                  <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px]">
                    {selected.old_values
                      ? JSON.stringify(selected.old_values, null, 2)
                      : "null (newly created record)"}
                  </pre>
                </div>
                <div>
                  <p className="mb-1 font-semibold">New Value</p>
                  <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px]">
                    {JSON.stringify(selected.new_values, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
