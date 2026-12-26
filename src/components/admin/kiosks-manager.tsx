"use client";

import * as React from "react";
import { Loader2, Monitor, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Department, KioskListItem, KioskLocationType } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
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
import { formatISTDateTime } from "@/lib/time";

function generateKioskPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let result = "Kiosk@";
  const arr = new Uint32Array(8);
  crypto.getRandomValues(arr);
  for (let i = 0; i < arr.length; i++) {
    result += chars[arr[i] % chars.length];
  }
  return result;
}

const LOCATION_LABELS: Record<KioskLocationType, string> = {
  campus_gate: "Campus Gate",
  department: "Department",
  classroom: "Classroom (Future)",
};

export function KiosksManager({
  initialKiosks,
  departments,
}: {
  initialKiosks: KioskListItem[];
  departments: Department[];
}) {
  const [kiosks, setKiosks] = React.useState<KioskListItem[]>(initialKiosks);
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  React.useEffect(() => {
    const update = () => setNowMs(Date.now());
    const timeout = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);
  const [editing, setEditing] = React.useState<KioskListItem | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState("");
  const [kioskCode, setKioskCode] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [tempPassword, setTempPassword] = React.useState("");
  const [locationType, setLocationType] = React.useState<KioskLocationType>("campus_gate");
  const [departmentId, setDepartmentId] = React.useState<string>("none");
  const [overrideRadius, setOverrideRadius] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);

  function openCreate() {
    setEditing(null);
    setName("");
    setKioskCode(`KIOSK-${String(kiosks.length + 1).padStart(2, "0")}`);
    setEmail("");
    setTempPassword(generateKioskPassword());
    setLocationType("campus_gate");
    setDepartmentId("none");
    setOverrideRadius("");
    setIsActive(true);
    setDialogOpen(true);
  }

  function openEdit(kiosk: KioskListItem) {
    setEditing(kiosk);
    setName(kiosk.name);
    setKioskCode(kiosk.kiosk_code);
    setEmail(kiosk.profile.email);
    setTempPassword("");
    setLocationType(kiosk.location_type);
    setDepartmentId(kiosk.department_id ?? "none");
    setOverrideRadius(kiosk.override_radius_meters ? String(kiosk.override_radius_meters) : "");
    setIsActive(kiosk.is_active);
    setDialogOpen(true);
  }

  async function refresh() {
    const res = await fetch("/api/admin/kiosks");
    if (res.ok) {
      const data = await res.json();
      setKiosks(data.kiosks ?? []);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = editing
        ? {
            name,
            kiosk_code: kioskCode,
            location_type: locationType,
            department_id: departmentId === "none" ? null : departmentId,
            override_radius_meters: overrideRadius ? Number(overrideRadius) : null,
            is_active: isActive,
          }
        : {
            name,
            kiosk_code: kioskCode,
            email: email.trim(),
            temporary_password: tempPassword,
            location_type: locationType,
            department_id: departmentId === "none" ? null : departmentId,
            override_radius_meters: overrideRadius ? Number(overrideRadius) : null,
          };

      const res = await fetch(
        editing ? `/api/admin/kiosks/${editing.id}` : "/api/admin/kiosks",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save kiosk.");
        setSaving(false);
        return;
      }

      toast.success(
        editing
          ? "Kiosk updated."
          : "Kiosk account created! Sign in on your tablet and change the temporary password."
      );
      setDialogOpen(false);
      await refresh();
    } catch {
      toast.error("Network error while saving kiosk.");
    } finally {
      setSaving(false);
    }
  }

  function isOnline(heartbeat: string | null) {
    if (!heartbeat || nowMs === null) return false;
    return nowMs - new Date(heartbeat).getTime() < 2 * 60 * 1000;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kiosks"
        description="Dedicated display accounts that show the rotating 30-second QR code (Phase 2). Supports classrooms for future lecture attendance."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Kiosk
          </Button>
        }
      />

      {kiosks.length === 0 ? (
        <EmptyState
          icon={Monitor}
          title="No kiosks added yet"
          description="Create a kiosk login for the tablet or monitor placed at your college gate."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Kiosk
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kiosk</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Last Seen</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kiosks.map((kiosk) => {
                const online = isOnline(kiosk.last_heartbeat_at);
                return (
                  <TableRow key={kiosk.id}>
                    <TableCell>
                      <p className="font-medium">{kiosk.name}</p>
                      <p className="text-xs text-muted-foreground">{kiosk.profile.email}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {kiosk.kiosk_code}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <p>{LOCATION_LABELS[kiosk.location_type]}</p>
                      {kiosk.department && (
                        <p className="text-xs text-muted-foreground">{kiosk.department.name}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {kiosk.last_heartbeat_at ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              online ? "bg-emerald-500" : "bg-muted-foreground/40"
                            }`}
                          />
                          {formatISTDateTime(kiosk.last_heartbeat_at)}
                        </div>
                      ) : (
                        "Never connected"
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <Badge variant={kiosk.is_active ? "success" : "secondary"}>
                          {kiosk.is_active ? "Active" : "Deactivated"}
                        </Badge>
                        {kiosk.is_active && kiosk.profile.must_change_password && (
                          <Badge variant="warning" className="text-[10px]">
                            Temp Password
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(kiosk)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Kiosk" : "Add Kiosk Display"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update kiosk metadata or deactivate this screen."
                : "Kiosk accounts can only display the rotating QR code after changing their temporary password."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="kiosk-name">Display Name</Label>
                <Input
                  id="kiosk-name"
                  placeholder="e.g., Main Gate Tablet"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="kiosk-code">Kiosk Code</Label>
                <Input
                  id="kiosk-code"
                  placeholder="KIOSK-01"
                  value={kioskCode}
                  onChange={(e) => setKioskCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
            </div>

            {!editing && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="kiosk-email">Kiosk Login Email</Label>
                  <Input
                    id="kiosk-email"
                    type="email"
                    placeholder="gate-kiosk@college.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="kiosk-pass">Temporary Password</Label>
                  <div className="flex gap-2">
                    <Input
                      id="kiosk-pass"
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      minLength={8}
                      required
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setTempPassword(generateKioskPassword())}
                    >
                      Generate
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Location Type</Label>
                <Select
                  value={locationType}
                  onValueChange={(v) => setLocationType(v as KioskLocationType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="campus_gate">Campus Gate</SelectItem>
                    <SelectItem value="department">Department</SelectItem>
                    <SelectItem value="classroom">Classroom (Future)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Department (optional)</Label>
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Whole Campus</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="kiosk-radius">Override Radius (meters, optional)</Label>
              <Input
                id="kiosk-radius"
                type="number"
                min={10}
                max={5000}
                placeholder="Leave blank to use Campus Settings radius"
                value={overrideRadius}
                onChange={(e) => setOverrideRadius(e.target.value)}
              />
            </div>

            {editing && (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Active</p>
                  <p className="text-xs text-muted-foreground">
                    Deactivating blocks this kiosk from signing in or showing QR codes
                  </p>
                </div>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            )}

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
                {editing ? "Save Changes" : "Create Kiosk"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
