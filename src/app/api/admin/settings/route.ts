import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { campusSettingsSchema } from "@/lib/validators/phase1";

export async function GET() {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const supabase = await createClient();
  const [{ data: settings, error: settingsErr }, { data: shifts }] =
    await Promise.all([
      supabase.from("campus_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("shifts").select("*").order("created_at", { ascending: true }),
    ]);

  if (settingsErr) {
    return NextResponse.json({ error: settingsErr.message }, { status: 500 });
  }
  return NextResponse.json({ settings, shifts: shifts ?? [] });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = campusSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campus_settings")
    .update({
      ...parsed.data,
      default_shift_id: parsed.data.default_shift_id ?? null,
      updated_by: auth.profile.id,
    })
    .eq("id", 1)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ settings: data });
}
