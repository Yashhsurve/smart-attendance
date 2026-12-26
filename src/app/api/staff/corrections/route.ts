import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createCorrectionSchema } from "@/lib/validators/phase3";
import { istDateTimeToISO } from "@/lib/time";

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["staff"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid correction request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  // Check if a record exists for target_date so we can link it cleanly
  const { data: existingRec } = await supabase
    .from("attendance_records")
    .select("id")
    .eq("staff_id", auth.profile.id)
    .eq("attendance_date", d.target_date)
    .maybeSingle();

  const { data, error } = await supabase
    .from("attendance_corrections")
    .insert({
      staff_id: auth.profile.id,
      attendance_record_id: existingRec?.id ?? null,
      target_date: d.target_date,
      requested_check_in_at: d.requested_check_in
        ? istDateTimeToISO(d.target_date, d.requested_check_in)
        : null,
      requested_check_out_at: d.requested_check_out
        ? istDateTimeToISO(d.target_date, d.requested_check_out)
        : null,
      reason: d.reason,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, correction: data }, { status: 201 });
}
