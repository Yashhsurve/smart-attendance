import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { manualAttendanceEditSchema } from "@/lib/validators/phase3";
import { istDateTimeToISO } from "@/lib/time";

/**
 * Direct manual attendance edit (also used to resolve flagged missing_checkout
 * or < 4h short-shift records) via atomic RPC `apply_manual_attendance_edit`.
 */
export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = manualAttendanceEditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid manual edit input." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const checkInIso = d.check_in_time
    ? istDateTimeToISO(d.target_date, d.check_in_time)
    : null;
  const checkOutIso = d.check_out_time
    ? istDateTimeToISO(d.target_date, d.check_out_time)
    : null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("apply_manual_attendance_edit", {
    p_staff_id: d.staff_id,
    p_target_date: d.target_date,
    p_actor_id: auth.profile.id,
    p_check_in_at: checkInIso,
    p_check_out_at: checkOutIso,
    p_status_override: d.status_override === "auto" ? null : d.status_override,
    p_reason: d.reason,
  });

  if (error) {
    console.error("[admin/corrections/manual] RPC error:", error);
    return NextResponse.json(
      { error: error.message || "Could not apply manual attendance edit." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, record: data });
}
