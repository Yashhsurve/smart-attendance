import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createLeaveSchema } from "@/lib/validators/phase3";
import { countDaysInclusive } from "@/lib/time";

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["staff"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createLeaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid leave request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const totalDays = d.is_half_day ? 0.5 : countDaysInclusive(d.start_date, d.end_date);
  if (totalDays <= 0) {
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  }

  const supabase = await createClient();

  // Check overlapping pending/approved leave requests
  const { data: overlaps } = await supabase
    .from("leave_requests")
    .select("id, start_date, end_date, status")
    .eq("staff_id", auth.profile.id)
    .in("status", ["pending", "approved"])
    .lte("start_date", d.end_date)
    .gte("end_date", d.start_date)
    .limit(1);

  if (overlaps && overlaps.length > 0) {
    return NextResponse.json(
      {
        error: `You already have a ${overlaps[0].status} leave request covering ${overlaps[0].start_date} to ${overlaps[0].end_date}.`,
      },
      { status: 409 }
    );
  }

  // Uses cookie-authenticated client so RLS enforces status='pending' & NULL review fields
  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      staff_id: auth.profile.id,
      leave_type: d.leave_type,
      start_date: d.start_date,
      end_date: d.end_date,
      is_half_day: d.is_half_day,
      total_days: totalDays,
      reason: d.reason,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, leave: data }, { status: 201 });
}
