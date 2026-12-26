"use client";

import * as React from "react";
import { Clock, Info, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Shift } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  WEEKDAY_OPTIONS,
  addMinutesToTime,
  formatDuration,
  formatTime12h,
  formatWorkingDays,
} from "@/lib/time";

interface ShiftFormState {
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
  late_half_day_after_minutes: number;
  half_day_threshold_minutes: number;
  full_day_threshold_minutes: number;
  working_days: number[];
  is_active: boolean;
}

const DEFAULT_FORM: ShiftFormState = {
  name: "",
  start_time: "09:00",
  end_time: "17:00",
  grace_minutes: 15,
  late_half_day_after_minutes: 90,
  half_day_threshold_minutes: 240,
  full_day_threshold_minutes: 420,
  working_days: [1, 2, 3, 4, 5, 6],
  is_active: true,
};

export function ShiftsManager({
  initialShifts,
  defaultShiftId,
}: {
  initialShifts: Shift[];
  defaultShiftId: string | null;
}) {
  const [shifts, setShifts] = React.useState<Shift[]>(initialShifts);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Shift | null>(null);
  const [form, setForm] = React.useState<ShiftFormState>(DEFAULT_FORM);
  const [saving, setSaving] = React.useState(false);

  function openCreate() {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setDialogOpen(true);
  }

  function openEdit(shift: Shift) {
    setEditing(shift);
    setForm({
      name: shift.name,
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
      grace_minutes: shift.grace_minutes,
      late_half_day_after_minutes: shift.late_half_day_after_minutes,
      half_day_threshold_minutes: shift.half_day_threshold_minutes,
      full_day_threshold_minutes: shift.full_day_threshold_minutes,
      working_days: [...shift.working_days],
      is_active: shift.is_active,
    });
    setDialogOpen(true);
  }

  function toggleWeekday(day: number) {
    setForm((prev) => {
      const exists = prev.working_days.includes(day);
      const next = exists
        ? prev.working_days.filter((d) => d !== day)
        : [...prev.working_days, day].sort((a, b) => a - b);
      return { ...prev, working_days: next };
    });
  }

  async function refresh() {
    const res = await fetch("/api/admin/shifts");
    if (res.ok) {
      const data = await res.json();
      setShifts(data.shifts ?? []);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const endpoint = editing
        ? `/api/admin/shifts/${editing.id}`
        : "/api/admin/shifts";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save shift.");
        setSaving(false);
        return;
      }

      toast.success(editing ? "Shift rules updated." : "Shift created.");
      setDialogOpen(false);
      await refresh();
    } catch {
      toast.error("Network error while saving shift.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shifts & Rules"
        description="Configure timings, grace period, half-day thresholds, and working days used to calculate attendance status automatically."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Shift
          </Button>
        }
      />

      {shifts.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No shifts configured"
          description="Create a shift to define college hours and attendance rules."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Shift
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {shifts.map((shift) => {
            const isDefault = shift.id === defaultShiftId;
            return (
              <Card key={shift.id} className={!shift.is_active ? "opacity-75" : undefined}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{shift.name}</CardTitle>
                      {isDefault && <Badge variant="default">Default</Badge>}
                      <Badge variant={shift.is_active ? "success" : "secondary"}>
                        {shift.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {formatTime12h(shift.start_time)} – {formatTime12h(shift.end_time)} ·{" "}
                      {formatWorkingDays(shift.working_days)}
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openEdit(shift)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">On time until</p>
                    <p className="font-semibold">
                      {addMinutesToTime(shift.start_time, shift.grace_minutes)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {shift.grace_minutes} min grace
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Late = Half-Day after</p>
                    <p className="font-semibold">
                      {addMinutesToTime(shift.start_time, shift.late_half_day_after_minutes)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {shift.late_half_day_after_minutes} min late
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Full-Day Minimum</p>
                    <p className="font-semibold">
                      {formatDuration(shift.full_day_threshold_minutes)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Below = Half-Day</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Short-Shift Review</p>
                    <p className="font-semibold">
                      &lt; {formatDuration(shift.half_day_threshold_minutes)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Half-Day + Admin Review
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Shift Rules" : "Add Shift"}</DialogTitle>
            <DialogDescription>
              All times are evaluated in Asia/Kolkata (IST) using server time only.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="shift-name">Shift Name</Label>
              <Input
                id="shift-name"
                placeholder="e.g., Morning Shift"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="shift-start">Start Time</Label>
                <Input
                  id="shift-start"
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-end">End Time</Label>
                <Input
                  id="shift-end"
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="shift-grace">Grace Period (minutes)</Label>
                <Input
                  id="shift-grace"
                  type="number"
                  min={0}
                  max={180}
                  value={form.grace_minutes}
                  onChange={(e) =>
                    setForm({ ...form, grace_minutes: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-late-half">Late → Half-Day After (min)</Label>
                <Input
                  id="shift-late-half"
                  type="number"
                  min={0}
                  max={480}
                  value={form.late_half_day_after_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      late_half_day_after_minutes: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="shift-full">Full-Day Threshold (minutes)</Label>
                <Input
                  id="shift-full"
                  type="number"
                  min={60}
                  max={960}
                  value={form.full_day_threshold_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      full_day_threshold_minutes: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="shift-half">Review Threshold (minutes)</Label>
                <Input
                  id="shift-half"
                  type="number"
                  min={30}
                  max={720}
                  value={form.half_day_threshold_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      half_day_threshold_minutes: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Working Days</Label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map((day) => {
                  const selected = form.working_days.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleWeekday(day.value)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background hover:bg-accent"
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live rule preview */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Info className="h-3.5 w-3.5 text-primary" />
                Live Rule Preview
              </p>
              <p className="text-muted-foreground">
                • Present if check-in by{" "}
                <strong>{addMinutesToTime(form.start_time, form.grace_minutes)}</strong>;
                Late after that; Half-Day if after{" "}
                <strong>
                  {addMinutesToTime(form.start_time, form.late_half_day_after_minutes)}
                </strong>
                .
              </p>
              <p className="text-muted-foreground">
                • Work time below{" "}
                <strong>{formatDuration(form.full_day_threshold_minutes)}</strong> =
                Half-Day. Below{" "}
                <strong>{formatDuration(form.half_day_threshold_minutes)}</strong> =
                Half-Day + <strong>Admin Review</strong>.
              </p>
              <p className="text-muted-foreground">
                • Missing check-out after day end = flagged as{" "}
                <strong>missing_checkout</strong> for Admin review (not present or absent).
              </p>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Active</p>
                <p className="text-xs text-muted-foreground">
                  Allow assigning staff to this shift
                </p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Save Shift Rules" : "Create Shift"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
