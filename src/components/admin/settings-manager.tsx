"use client";

import * as React from "react";
import { Crosshair, Loader2, Save, Clock } from "lucide-react";
import { toast } from "sonner";
import type { CampusSettings, Shift } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WEEKDAY_OPTIONS } from "@/lib/time";

export function SettingsManager({
  initialSettings,
  initialShifts,
}: {
  initialSettings: CampusSettings;
  initialShifts: Shift[];
}) {
  const [settings, setSettings] = React.useState(initialSettings);
  const [shifts, setShifts] = React.useState(initialShifts);
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [savingShift, setSavingShift] = React.useState(false);
  const [locating, setLocating] = React.useState(false);

  const selectedShift =
    shifts.find((s) => s.id === settings.default_shift_id) ?? shifts[0] ?? null;

  const [shiftForm, setShiftForm] = React.useState(
    selectedShift
      ? {
          id: selectedShift.id,
          name: selectedShift.name,
          start_time: selectedShift.start_time.slice(0, 5),
          end_time: selectedShift.end_time.slice(0, 5),
          grace_minutes: selectedShift.grace_minutes,
          late_half_day_after_minutes: selectedShift.late_half_day_after_minutes,
          half_day_threshold_minutes: selectedShift.half_day_threshold_minutes,
          full_day_threshold_minutes: selectedShift.full_day_threshold_minutes,
          working_days: [...selectedShift.working_days],
          is_active: selectedShift.is_active,
        }
      : null
  );

  function syncShiftForm(shiftId: string) {
    const found = shifts.find((s) => s.id === shiftId);
    if (!found) return;
    setShiftForm({
      id: found.id,
      name: found.name,
      start_time: found.start_time.slice(0, 5),
      end_time: found.end_time.slice(0, 5),
      grace_minutes: found.grace_minutes,
      late_half_day_after_minutes: found.late_half_day_after_minutes,
      half_day_threshold_minutes: found.half_day_threshold_minutes,
      full_day_threshold_minutes: found.full_day_threshold_minutes,
      working_days: [...found.working_days],
      is_active: found.is_active,
    });
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      toast.error("Your browser does not support GPS location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSettings((prev) => ({
          ...prev,
          campus_lat: Number(pos.coords.latitude.toFixed(6)),
          campus_lng: Number(pos.coords.longitude.toFixed(6)),
        }));
        toast.success("Coordinates updated from your current location.");
        setLocating(false);
      },
      (err) => {
        toast.error(err.message || "Could not fetch location. Allow GPS permission.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function saveCampusSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          college_name: settings.college_name,
          timezone: settings.timezone,
          campus_lat: Number(settings.campus_lat),
          campus_lng: Number(settings.campus_lng),
          campus_radius_meters: Number(settings.campus_radius_meters),
          max_gps_accuracy_meters: Number(settings.max_gps_accuracy_meters),
          qr_rotation_seconds: Number(settings.qr_rotation_seconds),
          qr_grace_seconds: Number(settings.qr_grace_seconds),
          min_checkout_gap_minutes: Number(settings.min_checkout_gap_minutes),
          default_shift_id: settings.default_shift_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save campus settings.");
        return;
      }
      setSettings(data.settings);
      toast.success("Campus settings saved.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function saveDefaultShiftRules(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftForm) return;
    setSavingShift(true);
    try {
      const res = await fetch(`/api/admin/shifts/${shiftForm.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: shiftForm.name,
          start_time: shiftForm.start_time,
          end_time: shiftForm.end_time,
          grace_minutes: Number(shiftForm.grace_minutes),
          late_half_day_after_minutes: Number(shiftForm.late_half_day_after_minutes),
          half_day_threshold_minutes: Number(shiftForm.half_day_threshold_minutes),
          full_day_threshold_minutes: Number(shiftForm.full_day_threshold_minutes),
          working_days: shiftForm.working_days,
          is_active: shiftForm.is_active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update default shift rules.");
        return;
      }
      setShifts((prev) =>
        prev.map((s) => (s.id === data.shift.id ? data.shift : s))
      );
      toast.success("Default shift rules updated.");
    } finally {
      setSavingShift(false);
    }
  }

  function toggleDay(day: number) {
    setShiftForm((prev) => {
      if (!prev) return prev;
      const exists = prev.working_days.includes(day);
      const next = exists
        ? prev.working_days.filter((d) => d !== day)
        : [...prev.working_days, day].sort((a, b) => a - b);
      return { ...prev, working_days: next };
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Settings"
        description="Configure your college identity, geofence radius (default 150 m), rotating QR timing, and default shift rules."
      />

      <form onSubmit={saveCampusSettings}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Campus, Geofence & QR Rules</CardTitle>
            <CardDescription>
              All timestamps are stored on the server and displayed in {settings.timezone}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="college-name">College Name</Label>
                <Input
                  id="college-name"
                  value={settings.college_name}
                  onChange={(e) =>
                    setSettings({ ...settings, college_name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Default Shift (for new staff)</Label>
                <Select
                  value={settings.default_shift_id ?? "none"}
                  onValueChange={(v) => {
                    const id = v === "none" ? null : v;
                    setSettings({ ...settings, default_shift_id: id });
                    if (id) syncShiftForm(id);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose default shift" />
                  </SelectTrigger>
                  <SelectContent>
                    {shifts.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="campus-lat">Campus Latitude</Label>
                <Input
                  id="campus-lat"
                  type="number"
                  step="any"
                  value={settings.campus_lat}
                  onChange={(e) =>
                    setSettings({ ...settings, campus_lat: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="campus-lng">Campus Longitude</Label>
                <Input
                  id="campus-lng"
                  type="number"
                  step="any"
                  value={settings.campus_lng}
                  onChange={(e) =>
                    setSettings({ ...settings, campus_lng: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                  className="w-full"
                >
                  {locating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Crosshair className="h-4 w-4" />
                  )}
                  Use My Location
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="campus-radius">Campus Radius (meters)</Label>
                <Input
                  id="campus-radius"
                  type="number"
                  min={10}
                  max={5000}
                  value={settings.campus_radius_meters}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      campus_radius_meters: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="max-gps">Max GPS Accuracy (m)</Label>
                <Input
                  id="max-gps"
                  type="number"
                  min={10}
                  max={1000}
                  value={settings.max_gps_accuracy_meters}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      max_gps_accuracy_meters: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="qr-rot">QR Rotation (seconds)</Label>
                <Input
                  id="qr-rot"
                  type="number"
                  min={10}
                  max={300}
                  value={settings.qr_rotation_seconds}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      qr_rotation_seconds: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="qr-grace">QR Grace Window (sec)</Label>
                <Input
                  id="qr-grace"
                  type="number"
                  min={0}
                  max={60}
                  value={settings.qr_grace_seconds}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      qr_grace_seconds: Number(e.target.value),
                    })
                  }
                  required
                />
              </div>
            </div>

            <div className="max-w-xs space-y-2">
              <Label htmlFor="checkout-gap">Min Gap Before Check-Out (minutes)</Label>
              <Input
                id="checkout-gap"
                type="number"
                min={1}
                max={180}
                value={settings.min_checkout_gap_minutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    min_checkout_gap_minutes: Number(e.target.value),
                  })
                }
                required
              />
              <p className="text-xs text-muted-foreground">
                Blocks accidental double-scans from immediately triggering check-out.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={savingSettings}>
                {savingSettings ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Campus Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {shiftForm && (
        <form onSubmit={saveDefaultShiftRules}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-primary" />
                Default Shift Defaults ({shiftForm.name})
              </CardTitle>
              <CardDescription>
                Quickly edit all default attendance rules for your primary shift right here. Manage additional shifts under Shifts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="ds-start">Start Time</Label>
                  <Input
                    id="ds-start"
                    type="time"
                    value={shiftForm.start_time}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, start_time: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-end">End Time</Label>
                  <Input
                    id="ds-end"
                    type="time"
                    value={shiftForm.end_time}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, end_time: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-grace">Grace Period (min)</Label>
                  <Input
                    id="ds-grace"
                    type="number"
                    min={0}
                    max={180}
                    value={shiftForm.grace_minutes}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, grace_minutes: Number(e.target.value) })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-late">Late → Half-Day After (min)</Label>
                  <Input
                    id="ds-late"
                    type="number"
                    min={0}
                    max={480}
                    value={shiftForm.late_half_day_after_minutes}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
                        late_half_day_after_minutes: Number(e.target.value),
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-full">Full-Day Min Work (min, 7h=420)</Label>
                  <Input
                    id="ds-full"
                    type="number"
                    min={60}
                    max={960}
                    value={shiftForm.full_day_threshold_minutes}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
                        full_day_threshold_minutes: Number(e.target.value),
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-half">Review Min Work (min, 4h=240)</Label>
                  <Input
                    id="ds-half"
                    type="number"
                    min={30}
                    max={720}
                    value={shiftForm.half_day_threshold_minutes}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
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
                    const selected = shiftForm.working_days.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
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

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={savingShift}>
                  {savingShift ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Default Shift Rules
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
