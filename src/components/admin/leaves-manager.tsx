"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CheckCircle2, Loader2, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { formatISTDate } from "@/lib/time";

export interface AdminLeaveRow {
  id: string;
  staff_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  total_days: number;
  reason: string;
  status: string;
  review_comment: string | null;
  reviewed_at: string | null;
  created_at: string;
  staff_name: string;
  employee_code: string;
  department_name: string;
}

const STATUS_VARIANT: Record<string, "warning" | "success" | "destructive" | "secondary"> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  cancelled: "secondary",
};

export function LeavesManager({ initialLeaves }: { initialLeaves: AdminLeaveRow[] }) {
  const router = useRouter();
  const [leaves, setLeaves] = React.useState(initialLeaves);
  const [statusFilter, setStatusFilter] = React.useState("pending");
  const [search, setSearch] = React.useState("");

  const [reviewTarget, setReviewTarget] = React.useState<AdminLeaveRow | null>(null);
  const [decision, setDecision] = React.useState<"approved" | "rejected">("approved");
  const [comment, setComment] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const filtered = leaves.filter((lv) => {
    const matchesStatus = statusFilter === "all" || lv.status === statusFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      lv.staff_name.toLowerCase().includes(q) ||
      lv.employee_code.toLowerCase().includes(q) ||
      lv.reason.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  function openReview(row: AdminLeaveRow, nextDecision: "approved" | "rejected") {
    setReviewTarget(row);
    setDecision(nextDecision);
    setComment("");
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/leaves/${reviewTarget.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, review_comment: comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not review leave request.");
        return;
      }

      toast.success(
        `Leave request ${decision}. Audit log recorded automatically.`
      );
      setLeaves((prev) =>
        prev.map((lv) =>
          lv.id === reviewTarget.id
            ? {
                ...lv,
                status: decision,
                review_comment: comment.trim() || null,
                reviewed_at: new Date().toISOString(),
              }
            : lv
        )
      );
      setReviewTarget(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave Requests"
        description="Approve or reject staff leave requests. Every decision is saved atomically with an immutable audit log entry."
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search staff or reason..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="all">All Requests</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No leave requests found"
          description={
            statusFilter === "pending"
              ? "All caught up! There are no pending leave requests."
              : "Try changing the status filter or search query."
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Type & Dates</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((lv) => (
                <TableRow key={lv.id}>
                  <TableCell>
                    <p className="font-medium">{lv.staff_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {lv.employee_code} · {lv.department_name}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm font-medium capitalize">{lv.leave_type}</p>
                    <p className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatISTDate(`${lv.start_date}T00:00:00+05:30`)}
                      {lv.start_date !== lv.end_date &&
                        ` – ${formatISTDate(`${lv.end_date}T00:00:00+05:30`)}`}
                    </p>
                  </TableCell>
                  <TableCell className="font-medium">{lv.total_days}</TableCell>
                  <TableCell className="max-w-xs">
                    <p className="text-sm truncate" title={lv.reason}>
                      {lv.reason}
                    </p>
                    {lv.review_comment && (
                      <p className="text-xs text-muted-foreground truncate">
                        Note: {lv.review_comment}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={STATUS_VARIANT[lv.status] ?? "secondary"}
                      className="capitalize"
                    >
                      {lv.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {lv.status === "pending" ? (
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                          onClick={() => openReview(lv, "approved")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() => openReview(lv, "rejected")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">Reviewed</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              {decision === "approved" ? "Approve" : "Reject"} Leave Request
            </DialogTitle>
            <DialogDescription>
              {reviewTarget
                ? `${reviewTarget.staff_name} — ${reviewTarget.leave_type} leave (${reviewTarget.total_days} day${reviewTarget.total_days === 1 ? "" : "s"}).`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="lv-comment">Admin Comment (optional)</Label>
              <Textarea
                id="lv-comment"
                placeholder="Add a note for the staff member and audit log..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewTarget(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decision === "rejected" ? "destructive" : "default"}
                disabled={saving}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm {decision === "approved" ? "Approval" : "Rejection"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
