"use client";

import * as React from "react";
import {
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Upload,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AppointmentType,
  Department,
  GenderType,
  Shift,
  StaffListItem,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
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
import { formatISTDateTime, todayISTDateString } from "@/lib/time";

interface StaffManagerProps {
  initialStaff: StaffListItem[];
  departments: Department[];
  shifts: Shift[];
  defaultShiftId: string | null;
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let result = "Col@";
  const arr = new Uint32Array(8);
  crypto.getRandomValues(arr);
  for (let i = 0; i < arr.length; i++) {
    result += chars[arr[i] % chars.length];
  }
  return result;
}

export function StaffManager({
  initialStaff,
  departments,
  shifts,
  defaultShiftId,
}: StaffManagerProps) {
  const [staff, setStaff] = React.useState<StaffListItem[]>(initialStaff);
  const [loadingList, setLoadingList] = React.useState(false);

  const [search, setSearch] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("active");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StaffListItem | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Device reset dialog
  const [resetTarget, setResetTarget] = React.useState<StaffListItem | null>(null);
  const [resetReason, setResetReason] = React.useState("Staff changed phone");
  const [resetting, setResetting] = React.useState(false);

  // Form fields
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [tempPassword, setTempPassword] = React.useState("");
  const [employeeCode, setEmployeeCode] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [shiftId, setShiftId] = React.useState("");
  const [designation, setDesignation] = React.useState("");
  const [appointmentType, setAppointmentType] = React.useState<AppointmentType>("permanent");
  const [gender, setGender] = React.useState<GenderType>("prefer_not_to_say");
  const [phone, setPhone] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [joinedOn, setJoinedOn] = React.useState(todayISTDateString());
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);

  const activeDepartments = departments.filter((d) => d.is_active);
  const activeShifts = shifts.filter((s) => s.is_active);

  const filtered = staff.filter((item) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.profile.full_name.toLowerCase().includes(q) ||
      item.profile.email.toLowerCase().includes(q) ||
      item.employee_code.toLowerCase().includes(q) ||
      item.designation.toLowerCase().includes(q);

    const matchesDept = deptFilter === "all" || item.department_id === deptFilter;
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" ? item.profile.is_active : !item.profile.is_active);

    return matchesSearch && matchesDept && matchesStatus;
  });

  async function refreshList() {
    setLoadingList(true);
    try {
      const res = await fetch("/api/admin/staff");
      if (res.ok) {
        const data = await res.json();
        setStaff(data.staff ?? []);
      }
    } finally {
      setLoadingList(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setFullName("");
    setEmail("");
    setTempPassword(generateTempPassword());
    setEmployeeCode(`EMP-${String(staff.length + 1).padStart(3, "0")}`);
    setDepartmentId(activeDepartments[0]?.id ?? "");
    setShiftId(defaultShiftId ?? activeShifts[0]?.id ?? "");
    setDesignation("Lecturer");
    setAppointmentType("permanent");
    setGender("prefer_not_to_say");
    setPhone("");
    setAddress("");
    setJoinedOn(todayISTDateString());
    setPhotoFile(null);
    setFormOpen(true);
  }

  function openEdit(item: StaffListItem) {
    setEditing(item);
    setFullName(item.profile.full_name);
    setEmail(item.profile.email);
    setTempPassword("");
    setEmployeeCode(item.employee_code);
    setDepartmentId(item.department_id);
    setShiftId(item.shift_id);
    setDesignation(item.designation);
    setAppointmentType(item.appointment_type);
    setGender(item.gender ?? "prefer_not_to_say");
    setPhone(item.phone ?? "");
    setAddress(item.address ?? "");
    setJoinedOn(item.joined_on);
    setPhotoFile(null);
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.set("full_name", fullName);
      fd.set("employee_code", employeeCode);
      fd.set("department_id", departmentId);
      fd.set("shift_id", shiftId);
      fd.set("designation", designation);
      fd.set("appointment_type", appointmentType);
      fd.set("gender", gender);
      if (phone.trim()) fd.set("phone", phone.trim());
      if (address.trim()) fd.set("address", address.trim());
      fd.set("joined_on", joinedOn);
      if (!editing) {
        fd.set("email", email.trim());
        fd.set("temporary_password", tempPassword);
      }
      if (photoFile) {
        fd.set("photo", photoFile);
      }

      const res = await fetch(
        editing ? `/api/admin/staff/${editing.id}` : "/api/admin/staff",
        {
          method: editing ? "PATCH" : "POST",
          body: fd,
        }
      );

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save staff member.");
        setSaving(false);
        return;
      }

      toast.success(
        editing
          ? "Staff profile updated."
          : "Staff created! Share the temporary password so they can log in and change it."
      );
      setFormOpen(false);
      await refreshList();
    } catch {
      toast.error("Network error while saving staff member.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(item: StaffListItem) {
    const nextActive = !item.profile.is_active;
    const confirmed = window.confirm(
      nextActive
        ? `Reactivate ${item.profile.full_name}? They will be able to sign in again.`
        : `Deactivate ${item.profile.full_name}? Their login will be blocked, but ALL attendance history is safely kept.`
    );
    if (!confirmed) return;

    const res = await fetch(`/api/admin/staff/${item.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: nextActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || "Failed to update account status.");
      return;
    }

    toast.success(
      nextActive
        ? `${item.profile.full_name} reactivated.`
        : `${item.profile.full_name} deactivated (history preserved).`
    );
    await refreshList();
  }

  async function handleResetDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/admin/staff/${resetTarget.id}/reset-device`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: resetReason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not reset device.");
        setResetting(false);
        return;
      }

      toast.success(
        `Registered device cleared for ${resetTarget.profile.full_name}. Their next scan will bind a new phone.`
      );
      setResetTarget(null);
      await refreshList();
    } finally {
      setResetting(false);
    }
  }

  const missingPrereqs = activeDepartments.length === 0 || activeShifts.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Management"
        description="Register staff with temporary passwords, manage profiles, deactivate accounts (history preserved), and reset registered phones."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={refreshList}
              title="Refresh list"
              disabled={loadingList}
            >
              <RefreshCw className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
            </Button>
            <Button onClick={openCreate} disabled={missingPrereqs}>
              <Plus className="h-4 w-4" />
              Add Staff
            </Button>
          </div>
        }
      />

      {missingPrereqs && (
        <Alert variant="warning">
          <span>
            Before adding staff, make sure at least one active{" "}
            <strong>Department</strong> and one active <strong>Shift</strong> exist.
          </span>
        </Alert>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, email, code, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={deptFilter} onValueChange={setDeptFilter}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="All Departments" />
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
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active Only</SelectItem>
            <SelectItem value="inactive">Deactivated</SelectItem>
            <SelectItem value="all">All Staff</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={staff.length === 0 ? "No staff registered yet" : "No matching staff"}
          description={
            staff.length === 0
              ? "Add your first staff member. They will be asked to change their temporary password on first login."
              : "Try clearing or adjusting your filters."
          }
          action={
            staff.length === 0 && !missingPrereqs ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Staff
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff Member</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Department & Role</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Device</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => {
                const initials = item.profile.full_name
                  .split(" ")
                  .map((p) => p[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();

                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {item.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.avatar_url}
                            alt={item.profile.full_name}
                            className="h-9 w-9 rounded-full object-cover border shrink-0"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium truncate">{item.profile.full_name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {item.profile.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {item.employee_code}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{item.department?.name ?? "—"}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {item.designation} · {item.appointment_type}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      {item.shift?.name ?? "—"}
                    </TableCell>
                    <TableCell>
                      {item.active_device ? (
                        <div className="text-xs">
                          <p className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <Smartphone className="h-3.5 w-3.5" />
                            Bound
                          </p>
                          <p className="text-muted-foreground truncate max-w-[140px]">
                            {item.active_device.device_label || "Registered phone"}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not bound yet</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <Badge variant={item.profile.is_active ? "success" : "secondary"}>
                          {item.profile.is_active ? "Active" : "Deactivated"}
                        </Badge>
                        {item.profile.is_active && item.profile.must_change_password && (
                          <Badge variant="warning" className="text-[10px]">
                            Temp Password
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      {item.active_device && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setResetReason("Staff changed phone");
                            setResetTarget(item);
                          }}
                          title="Reset registered device"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          Reset
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className={
                          item.profile.is_active
                            ? "text-destructive hover:text-destructive"
                            : "text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                        }
                        onClick={() => toggleStatus(item)}
                      >
                        {item.profile.is_active ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Reactivate
                          </>
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Add / Edit Staff Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Staff Details" : "Register New Staff"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update profile details or upload a new photo (saved privately in Supabase Storage)."
                : "A login account will be created with the temporary password. The staff member must change it on first login."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="staff-name">Full Name</Label>
                <Input
                  id="staff-name"
                  placeholder="e.g., Asha Kulkarni"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-code">Employee Code</Label>
                <Input
                  id="staff-code"
                  placeholder="e.g., EMP-001"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
            </div>

            {!editing && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="staff-email">Email (Login ID)</Label>
                  <Input
                    id="staff-email"
                    type="email"
                    placeholder="asha@college.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="staff-temp-pass">Temporary Password</Label>
                  <div className="flex gap-2">
                    <Input
                      id="staff-temp-pass"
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
                      onClick={() => setTempPassword(generateTempPassword())}
                    >
                      Generate
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Department</Label>
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments
                      .filter((d) => d.is_active || d.id === departmentId)
                      .map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Assigned Shift</Label>
                <Select value={shiftId} onValueChange={setShiftId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select shift" />
                  </SelectTrigger>
                  <SelectContent>
                    {shifts
                      .filter((s) => s.is_active || s.id === shiftId)
                      .map((s) => (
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
                <Label htmlFor="staff-designation">Designation</Label>
                <Input
                  id="staff-designation"
                  placeholder="e.g., Professor, HOD"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Appointment Type</Label>
                <Select
                  value={appointmentType}
                  onValueChange={(v) => setAppointmentType(v as AppointmentType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="permanent">Permanent / Regular</SelectItem>
                    <SelectItem value="temporary">Temporary</SelectItem>
                    <SelectItem value="visiting">Visiting</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Gender</Label>
                <Select
                  value={gender}
                  onValueChange={(v) => setGender(v as GenderType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                    <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="staff-phone">Mobile No. (optional)</Label>
                <Input
                  id="staff-phone"
                  placeholder="e.g., 98XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-joined">Joining Date</Label>
                <Input
                  id="staff-joined"
                  type="date"
                  value={joinedOn}
                  onChange={(e) => setJoinedOn(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="staff-address">Address (optional)</Label>
              <Textarea
                id="staff-address"
                placeholder="City / residential address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="staff-photo">Profile Photo (optional, max 2 MB)</Label>
              <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
                <Input
                  id="staff-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="border-0 p-0 shadow-none h-auto"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Save Changes" : "Register Staff"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Registered Device Dialog */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Registered Device</DialogTitle>
            <DialogDescription>
              {resetTarget
                ? `Unlink the phone currently registered to ${resetTarget.profile.full_name} (${resetTarget.active_device?.device_label ?? "Unknown device"}, registered ${formatISTDateTime(resetTarget.active_device?.registered_at)}).`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetDevice} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-reason">Reason for reset</Label>
              <Input
                id="reset-reason"
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder="e.g., Bought new phone / cleared browser data"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
                disabled={resetting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={resetting}>
                {resetting && <Loader2 className="h-4 w-4 animate-spin" />}
                Reset Device
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
