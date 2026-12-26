"use client";

import * as React from "react";
import { CalendarDays, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Holiday, HolidayType } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import { formatISTDate } from "@/lib/time";

export function HolidaysManager({ initialHolidays }: { initialHolidays: Holiday[] }) {
  const [holidays, setHolidays] = React.useState<Holiday[]>(initialHolidays);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Holiday | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [holidayDate, setHolidayDate] = React.useState("");
  const [name, setName] = React.useState("");
  const [holidayType, setHolidayType] = React.useState<HolidayType>("college");
  const [notes, setNotes] = React.useState("");

  function openCreate() {
    setEditing(null);
    setHolidayDate("");
    setName("");
    setHolidayType("college");
    setNotes("");
    setDialogOpen(true);
  }

  function openEdit(holiday: Holiday) {
    setEditing(holiday);
    setHolidayDate(holiday.holiday_date);
    setName(holiday.name);
    setHolidayType(holiday.holiday_type);
    setNotes(holiday.notes ?? "");
    setDialogOpen(true);
  }

  async function refresh() {
    const res = await fetch("/api/admin/holidays");
    if (res.ok) {
      const data = await res.json();
      setHolidays(data.holidays ?? []);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const endpoint = editing
        ? `/api/admin/holidays/${editing.id}`
        : "/api/admin/holidays";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holiday_date: holidayDate,
          name,
          holiday_type: holidayType,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save holiday.");
        setSaving(false);
        return;
      }

      toast.success(editing ? "Holiday updated." : "Holiday added.");
      setDialogOpen(false);
      await refresh();
    } catch {
      toast.error("Network error while saving holiday.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(holiday: Holiday) {
    if (!window.confirm(`Remove "${holiday.name}" (${holiday.holiday_date}) from holidays?`)) {
      return;
    }

    const res = await fetch(`/api/admin/holidays/${holiday.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Could not delete holiday.");
      return;
    }

    toast.success("Holiday removed.");
    await refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Holidays"
        description="Staff will not be marked absent on any holiday listed here."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Holiday
          </Button>
        }
      />

      {holidays.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No holidays added yet"
          description="Add public and college holidays so monthly attendance reports stay accurate."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Holiday
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Holiday</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {holidays.map((holiday) => (
                <TableRow key={holiday.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {formatISTDate(`${holiday.holiday_date}T00:00:00+05:30`)}
                  </TableCell>
                  <TableCell className="font-medium">{holiday.name}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        holiday.holiday_type === "public"
                          ? "default"
                          : holiday.holiday_type === "college"
                            ? "secondary"
                            : "outline"
                      }
                      className="capitalize"
                    >
                      {holiday.holiday_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-xs truncate">
                    {holiday.notes || "—"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(holiday)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleDelete(holiday)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Holiday" : "Add Holiday"}</DialogTitle>
            <DialogDescription>
              Dates on this calendar are automatically treated as holidays in reports.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="holiday-date">Date</Label>
              <Input
                id="holiday-date"
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="holiday-name">Holiday Name</Label>
              <Input
                id="holiday-name"
                placeholder="e.g., Republic Day"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={holidayType}
                onValueChange={(v) => setHolidayType(v as HolidayType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public Holiday</SelectItem>
                  <SelectItem value="college">College Holiday</SelectItem>
                  <SelectItem value="restricted">Restricted Holiday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="holiday-notes">Notes (optional)</Label>
              <Textarea
                id="holiday-notes"
                placeholder="Optional note or circular reference..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
                {editing ? "Save Changes" : "Add Holiday"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
