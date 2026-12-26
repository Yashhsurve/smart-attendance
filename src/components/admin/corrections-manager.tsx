"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  PenLine,
  Save,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  formatDuration,
  formatISTDate,
  formatISTTime,
  isoToISTTimeInput,
  todayISTDateString,
} from "@/lib/time";
import { STATUS_META } from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";

export interface CorrectionItem {
  id: string;
  staff_id: string;
  target_date: string;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  status: string;
  review_comment: string | null;
  created_at: string;
  staff_name: string;
  employee_code: string;
  department_name: string;
}

export interface NeedsReviewItem {
  id: string;
  staff_id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  work_minutes: number | null;
  display_status: AttendanceStatus;
  staff_name: string;
  employee_code: string;
  department_name: string;
}

export interface StaffOption {
  id: string;
  name: string;
  code: string;
}

export function CorrectionsManager({
  initialTab,
  initialCorrections,
  initialNeedsReview,
  staffOptions,
}: {
  initialTab: "requests" | "review" | "manual";
  initialCorrections: CorrectionItem[];
  initialNeedsReview: NeedsReviewItem[];
  staffOptions: StaffOption[];
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState(initialTab);
  const [corrections, setCorrections] = React.useState(initialCorrections);
  const [needsReview, setNeedsReview] = React.useState(initialNeedsReview);

  // Review request dialog
  const [reviewTarget, setReviewTarget] = React.useState<CorrectionItem | null>(null);
  const [decision, setDecision] = React.useState<"approved" | "rejected">("approved");
  const [comment, setComment] = React.useState("");
  const [reviewing, setReviewing] = React.useState(false);

  // Manual edit form
  const [staffId, setStaffId] = React.useState(staffOptions[0]?.id ?? "");
  const [targetDate, setTargetDate] = React.useState(todayISTDateString());
  const [checkInTime, setCheckInTime] = React.useState("");
  const [checkOutTime, setCheckOutTime] = React.useState("");
  const [statusOverride, setStatusOverride] = React.useState("auto");
  const [reason, setReason] = React.useState("");
  const [savingManual, setSavingManual] = React.useState(false);

  const pendingCount = corrections.filter((c) => c.status === "pending").length;

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      const res = await fetch("/api/admin/corrections/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correction_id: reviewTarget.id,
          decision,
          review_comment: comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not review correction.");
        return;
      }

      toast.success(
        `Correction ${decision}. Attendance and audit log updated together.`
      );
      setCorrections((prev) =>
        prev.map((c) =>
          c.id === reviewTarget.id
            ? { ...c, status: decision, review_comment: comment.trim() || null }
            : c
        )
      );
      if (decision === "approved") {
        setNeedsReview((prev) =>
          prev.filter(
            (r) =>
              !(
                r.staff_id === reviewTarget.staff_id &&
                r.attendance_date === reviewTarget.target_date
              )
          )
        );
      }
      setReviewTarget(null);
      router.refresh();
    } finally {
      setReviewing(false);
    }
  }

  function prefillFromReview(item: NeedsReviewItem) {
    setStaffId(item.staff_id);
    setTargetDate(item.attendance_date);
    setCheckInTime(isoToISTTimeInput(item.check_in_at));
    setCheckOutTime(isoToISTTimeInput(item.check_out_at) || "17:00");
    setStatusOverride("auto");
    setReason(
      item.display_status === "missing_checkout"
        ? "Resolved missing check-out after admin verification"
        : "Reviewed short shift (< 4 hours)"
    );
    setTab("manual");
  }

  async function submitManualEdit(e: React.FormEvent) {
    e.preventDefault();
    setSavingManual(true);
    try {
      const res = await fetch("/api/admin/corrections/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staff_id: staffId,
          target_date: targetDate,
          check_in_time: checkInTime,
          check_out_time: checkOutTime,
          status_override: statusOverride,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save manual edit.");
        return;
      }

      toast.success("Attendance updated & logged in Audit Logs.");
      setNeedsReview((prev) =>
        prev.filter(
          (r) => !(r.staff_id === staffId && r.attendance_date === targetDate)
        )
      );
      setReason("");
      router.refresh();
    } finally {
      setSavingManual(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Corrections & Review Queue"
        description="Resolve flagged missing check-outs or short shifts (< 4h), review staff requests, and make audited manual edits."
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as "requests" | "review" | "manual")}>
        <TabsList className="grid w-full max-w-lg grid-cols-3">
          <TabsTrigger value="requests">
            Requests {pendingCount > 0 ? `(${pendingCount})` : ""}
          </TabsTrigger>
          <TabsTrigger value="review">
            Needs Review {needsReview.length > 0 ? `(${needsReview.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="manual">Manual Edit</TabsTrigger>
        </TabsList>

        {/* TAB 1: Staff Correction Requests */}
        <TabsContent value="requests">
          {corrections.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No correction requests"
              description="Staff requests for missed punches or timing fixes will appear here."
            />
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Requested Times (IST)</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {corrections.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <p className="font-medium">{c.staff_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.employee_code} · {c.department_name}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatISTDate(`${c.target_date}T00:00:00+05:30`)}
                      </TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        <div>In: {c.requested_check_in_at ? formatISTTime(c.requested_check_in_at) : "Keep"}</div>
                        <div>Out: {c.requested_check_out_at ? formatISTTime(c.requested_check_out_at) : "Keep"}</div>
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <p className="text-sm truncate" title={c.reason}>
                          {c.reason}
                        </p>
                        {c.review_comment && (
                          <p className="text-xs text-muted-foreground truncate">
                            Note: {c.review_comment}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            c.status === "approved"
                              ? "success"
                              : c.status === "rejected"
                                ? "destructive"
                                : "warning"
                          }
                          className="capitalize"
                        >
                          {c.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {c.status === "pending" ? (
                          <div className="inline-flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-emerald-700 dark:text-emerald-400"
                              onClick={() => {
                                setReviewTarget(c);
                                setDecision("approved");
                                setComment("");
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive"
                              onClick={() => {
                                setReviewTarget(c);
                                setDecision("rejected");
                                setComment("");
                              }}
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
        </TabsContent>

        {/* TAB 2: Needs Review Queue (Missing Check-Outs + < 4h Short Shifts) */}
        <TabsContent value="review">
          {needsReview.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No records need review"
              description="Past-day missing check-outs and short shifts under 4 hours will appear here for Admin review."
            />
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Check-In / Out (IST)</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Flag</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {needsReview.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium">{item.staff_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.employee_code} · {item.department_name}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatISTDate(`${item.attendance_date}T00:00:00+05:30`)}
                      </TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {item.check_in_at ? formatISTTime(item.check_in_at) : "—"} →{" "}
                        {item.check_out_at ? formatISTTime(item.check_out_at) : "Missing"}
                      </TableCell>
                      <TableCell>{formatDuration(item.work_minutes)}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_META[item.display_status].variant}>
                          {item.display_status === "missing_checkout"
                            ? "Missing Check-Out"
                            : "Short Shift (< 4h)"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => prefillFromReview(item)}
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          Resolve
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: Direct Manual Attendance Edit */}
        <TabsContent value="manual">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">Manual Attendance Edit</CardTitle>
              <CardDescription>
                Every manual change requires a reason and atomically writes an immutable row in Audit Logs (who, when, old value, new value, reason).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitManualEdit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Staff Member</Label>
                    <Select value={staffId} onValueChange={setStaffId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select staff" />
                      </SelectTrigger>
                      <SelectContent>
                        {staffOptions.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.code} — {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="man-date">Date</Label>
                    <Input
                      id="man-date"
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="man-in">Check-In (IST)</Label>
                    <Input
                      id="man-in"
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="man-out">Check-Out (IST)</Label>
                    <Input
                      id="man-out"
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Status</Label>
                    <Select value={statusOverride} onValueChange={setStatusOverride}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (from shift rules)</SelectItem>
                        <SelectItem value="present">Present</SelectItem>
                        <SelectItem value="late">Late</SelectItem>
                        <SelectItem value="half_day">Half-Day</SelectItem>
                        <SelectItem value="absent">Absent</SelectItem>
                        <SelectItem value="on_leave">On Leave</SelectItem>
                        <SelectItem value="missing_checkout">Missing Check-Out</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="man-reason">Reason (required for audit log)</Label>
                  <Textarea
                    id="man-reason"
                    placeholder="Explain clearly why this record is being created or edited..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    required
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={savingManual || !staffId}>
                    {savingManual ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Audited Edit
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Review Dialog */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              {decision === "approved" ? "Approve" : "Reject"} Correction Request
            </DialogTitle>
            <DialogDescription>
              {reviewTarget
                ? `${reviewTarget.staff_name} — ${formatISTDate(`${reviewTarget.target_date}T00:00:00+05:30`)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReview} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="corr-review-comment">Admin Comment (optional)</Label>
              <Textarea
                id="corr-review-comment"
                placeholder="Note saved in the audit log..."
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
                disabled={reviewing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decision === "rejected" ? "destructive" : "default"}
                disabled={reviewing}
              >
                {reviewing && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm {decision === "approved" ? "Approval" : "Rejection"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
