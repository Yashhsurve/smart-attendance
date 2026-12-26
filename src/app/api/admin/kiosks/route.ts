import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createKioskSchema } from "@/lib/validators/phase1";

export async function GET() {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("kiosks")
    .select(
      `
      id,
      kiosk_code,
      name,
      location_type,
      department_id,
      override_lat,
      override_lng,
      override_radius_meters,
      is_active,
      last_heartbeat_at,
      created_at,
      updated_at,
      profile:profiles!inner (id, email, full_name, is_active, must_change_password),
      department:departments (id, code, name)
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const kiosks = (data ?? []).map((row) => ({
    ...row,
    profile: Array.isArray(row.profile) ? row.profile[0] : row.profile,
    department: Array.isArray(row.department) ? row.department[0] : row.department ?? null,
  }));

  return NextResponse.json({ kiosks });
}

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createKioskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid kiosk details." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if ((data.override_lat == null) !== (data.override_lng == null)) {
    return NextResponse.json(
      { error: "Provide both latitude and longitude overrides, or leave both blank." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: createdAuth, error: authCreateError } = await admin.auth.admin.createUser({
    email: data.email,
    password: data.temporary_password,
    email_confirm: true,
    user_metadata: { full_name: data.name, role: "kiosk" },
  });

  if (authCreateError || !createdAuth.user) {
    return NextResponse.json(
      { error: authCreateError?.message || "Could not create kiosk login account." },
      { status: 400 }
    );
  }

  const userId = createdAuth.user.id;

  try {
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      email: data.email,
      full_name: data.name,
      role: "kiosk",
      must_change_password: true,
      is_active: true,
    });
    if (profileError) throw new Error(profileError.message);

    const { error: kioskError } = await admin.from("kiosks").insert({
      id: userId,
      kiosk_code: data.kiosk_code,
      name: data.name,
      location_type: data.location_type,
      department_id: data.department_id ?? null,
      override_lat: data.override_lat ?? null,
      override_lng: data.override_lng ?? null,
      override_radius_meters: data.override_radius_meters ?? null,
      is_active: true,
    });
    if (kioskError) throw new Error(kioskError.message);

    return NextResponse.json({ ok: true, id: userId }, { status: 201 });
  } catch (err) {
    await admin.auth.admin.deleteUser(userId);
    const message = err instanceof Error ? err.message : "Failed to save kiosk.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
