"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  countDaysInclusive,
  formatISTDate,
  formatISTTime,
  isoToISTTimeInput,
  todayISTDateString,
} from "@/lib/time";

interface LeaveRow {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  total_days: number;
  reason: string;
  status: string;
  review_comment: string | null;
  created_at: string;
}

interface CorrectionRow {
  id: string;
  target_date: string;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  status: string;
  review_comment: string | null;
  created_at: string;
}

interface FlaggedDay {
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  status: string;
}

const STATUS_BADGE: Record<string, "warning" | "success" | "destructive" | "secondary"> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
  cancelled: "secondary",
};

export function StaffRequestsManager({
  initialTab,
  initialLeaves,
  initialCorrections,
  flaggedDays,
}: {
  initialTab: "leaves" | "corrections";
  initialLeaves: LeaveRow[];
  initialCorrections: CorrectionRow[];
  flaggedDays: FlaggedDay[];
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState(initialTab);
  const [leaves, setLeaves] = React.useState<LeaveRow[]>(initialLeaves);
  const [corrections, setCorrections] = React.useState<CorrectionRow[]>(initialCorrections);

  // Leave form
  const today = todayISTDateString();
  const [leaveType, setLeaveType] = React.useState("casual");
  const [isHalfDay, setIsHalfDay] = React.useState(false);
  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(today);
  const [leaveReason, setLeaveReason] = React.useState("");
  const [submittingLeave, setSubmittingLeave] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);

  // Correction form
  const [targetDate, setTargetDate] = React.useState(flaggedDays[0]?.attendance_date ?? today);
  const [reqCheckIn, setReqCheckIn] = React.useState(
    isoToISTTimeInput(flaggedDays[0]?.check_in_at)
  );
  const [reqCheckOut, setReqCheckOut] = React.useState(
    isoToISTTimeInput(flaggedDays[0]?.check_out_at)
  );
  const [corrReason, setCorrReason] = React.useState("");
  const [submittingCorr, setSubmittingCorr] = React.useState(false);

  const computedDays = isHalfDay ? 0.5 : countDaysInclusive(startDate, endDate);

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingLeave(true);
    try {
      const res = await fetch("/api/staff/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type: leaveType,
          start_date: startDate,
          end_date: isHalfDay ? startDate : endDate,
          is_half_day: isHalfDay,
          reason: leaveReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit leave request.");
        return;
      }
      toast.success("Leave request submitted for Admin approval.");
      setLeaves((prev) => [data.leave as LeaveRow, ...prev]);
      setLeaveReason("");
      router.refresh();
    } finally {
      setSubmittingLeave(false);
    }
  }

  async function handleCancelLeave(id: string) {
    if (!window.confirm("Cancel this pending leave request?")) return;
    setCancellingId(id);
    try {
      // Uses authenticated cookie client — RLS + DB guard trigger ensure staff can ONLY cancel own pending leave
      const supabase = createClient();
      const { error } = await supabase
        .from("leave_requests")
        .update({ status: "cancelled" })
        .eq("id", id);

      if (error) {
        toast.error(error.message || "Could not cancel leave request.");
        return;
      }
      toast.success("Leave request cancelled.");
      setLeaves((prev) =>
        prev.map((lv) => (lv.id === id ? { ...lv, status: "cancelled" } : lv))
      );
      router.refresh();
    } finally {
      setCancellingId(null);
    }
  }

  async function handleSubmitCorrection(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingCorr(true);
    try {
      const res = await fetch("/api/staff/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_date: targetDate,
          requested_check_in: reqCheckIn,
          requested_check_out: reqCheckOut,
          reason: corrReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit correction request.");
        return;
      }
      toast.success("Correction request submitted for Admin review.");
      setCorrections((prev) => [data.correction as CorrectionRow, ...prev]);
      setCorrReason("");
      router.refresh();
    } finally {
      setSubmittingCorr(false);
    }
  }

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as "leaves" | "corrections")}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="leaves">Leave</TabsTrigger>
          <TabsTrigger value="corrections">Corrections</TabsTrigger>
        </TabsList>

        {/* LEAVE TAB */}
        <TabsContent value="leaves" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Request Leave</CardTitle>
              <CardDescription className="text-xs">
                Admin will approve or reject your request with comments.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitLeave} className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Leave Type</Label>
                  <Select value={leaveType} onValueChange={setLeaveType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="casual">Casual Leave</SelectItem>
                      <SelectItem value="sick">Sick Leave</SelectItem>
                      <SelectItem value="earned">Earned Leave</SelectItem>
                      <SelectItem value="duty">On Duty</SelectItem>
                      <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <div>
                    <p className="text-xs font-medium">Half-Day Leave</p>
                    <p className="text-[11px] text-muted-foreground">Counts as 0.5 day</p>
                  </div>
                  <Switch
                    checked={isHalfDay}
                    onCheckedChange={(v) => {
                      setIsHalfDay(v);
                      if (v) setEndDate(startDate);
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="lv-start">From</Label>
                    <Input
                      id="lv-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (isHalfDay || endDate < e.target.value) {
                          setEndDate(e.target.value);
                        }
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lv-end">To</Label>
                    <Input
                      id="lv-end"
                      type="date"
                      value={isHalfDay ? startDate : endDate}
                      min={startDate}
                      disabled={isHalfDay}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Total: <strong>{computedDays}</strong> day{computedDays === 1 ? "" : "s"}
                </p>

                <div className="space-y-1.5">
                  <Label htmlFor="lv-reason">Reason</Label>
                  <Textarea
                    id="lv-reason"
                    placeholder="Briefly explain your leave request..."
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    rows={2}
                    required
                  />
                </div>

                <Button type="submit" className="w-full" disabled={submittingLeave}>
                  {submittingLeave ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Submit Leave Request
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold px-1">My Leave History</h2>
            {leaves.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-xs text-muted-foreground">
                  No leave requests yet.
                </CardContent>
              </Card>
            ) : (
              leaves.map((lv) => (
                <Card key={lv.id}>
                  <CardContent className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold capitalize">
                          {lv.leave_type} Leave ({lv.total_days}d)
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatISTDate(`${lv.start_date}T00:00:00+05:30`)}
                          {lv.start_date !== lv.end_date &&
                            ` – ${formatISTDate(`${lv.end_date}T00:00:00+05:30`)}`}
                        </p>
                      </div>
                      <Badge variant={STATUS_BADGE[lv.status] ?? "secondary"} className="capitalize">
                        {lv.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{lv.reason}</p>
                    {lv.review_comment && (
                      <p className="rounded bg-muted/60 px-2.5 py-1.5 text-xs">
                        <strong>Admin:</strong> {lv.review_comment}
                      </p>
                    )}
                    {lv.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        disabled={cancellingId === lv.id}
                        onClick={() => void handleCancelLeave(lv.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Request
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* CORRECTIONS TAB */}
        <TabsContent value="corrections" className="space-y-4">
          {flaggedDays.length > 0 && (
            <Card className="border-amber-300/60 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/30">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Days Flagged for Review
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {flaggedDays.map((day) => (
                  <div
                    key={day.attendance_date}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span>
                      <strong>{formatISTDate(`${day.attendance_date}T00:00:00+05:30`)}</strong>{" "}
                      — {day.check_out_at ? "Short shift (< 4h)" : "Missing check-out"}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        setTargetDate(day.attendance_date);
                        setReqCheckIn(isoToISTTimeInput(day.check_in_at));
                        setReqCheckOut(isoToISTTimeInput(day.check_out_at) || "17:00");
                      }}
                    >
                      Pre-fill
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Request Attendance Correction</CardTitle>
              <CardDescription className="text-xs">
                Times are in Asia/Kolkata (IST). Every approved change is logged in the audit trail.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitCorrection} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="corr-date">Date</Label>
                  <Input
                    id="corr-date"
                    type="date"
                    max={today}
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="corr-in">Check-In (IST)</Label>
                    <Input
                      id="corr-in"
                      type="time"
                      value={reqCheckIn}
                      onChange={(e) => setReqCheckIn(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="corr-out">Check-Out (IST)</Label>
                    <Input
                      id="corr-out"
                      type="time"
                      value={reqCheckOut}
                      onChange={(e) => setReqCheckOut(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="corr-reason">Reason</Label>
                  <Textarea
                    id="corr-reason"
                    placeholder="e.g., Forgot to scan out before leaving gate"
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    rows={2}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submittingCorr}>
                  {submittingCorr ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Submit Correction Request
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold px-1">My Correction History</h2>
            {corrections.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-xs text-muted-foreground">
                  No correction requests yet.
                </CardContent>
              </Card>
            ) : (
              corrections.map((c) => (
                <Card key={c.id}>
                  <CardContent className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">
                          {formatISTDate(`${c.target_date}T00:00:00+05:30`)}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          In: {c.requested_check_in_at ? formatISTTime(c.requested_check_in_at) : "—"} ·
                          Out: {c.requested_check_out_at ? formatISTTime(c.requested_check_out_at) : "—"}
                        </p>
                      </div>
                      <Badge variant={STATUS_BADGE[c.status] ?? "secondary"} className="capitalize">
                        {c.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{c.reason}</p>
                    {c.review_comment && (
                      <p className="rounded bg-muted/60 px-2.5 py-1.5 text-xs">
                        <strong>Admin:</strong> {c.review_comment}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
