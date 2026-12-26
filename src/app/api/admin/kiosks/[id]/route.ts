import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateKioskSchema } from "@/lib/validators/phase1";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateKioskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid kiosk update." },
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

  const { error: kioskError } = await admin
    .from("kiosks")
    .update({
      name: data.name,
      kiosk_code: data.kiosk_code,
      location_type: data.location_type,
      department_id: data.department_id ?? null,
      override_lat: data.override_lat ?? null,
      override_lng: data.override_lng ?? null,
      override_radius_meters: data.override_radius_meters ?? null,
      ...(typeof data.is_active === "boolean" ? { is_active: data.is_active } : {}),
    })
    .eq("id", id);

  if (kioskError) {
    return NextResponse.json({ error: kioskError.message }, { status: 400 });
  }

  const profilePatch: Record<string, unknown> = { full_name: data.name };
  if (typeof data.is_active === "boolean") {
    profilePatch.is_active = data.is_active;
    profilePatch.deactivated_at = data.is_active ? null : new Date().toISOString();
    await admin.auth.admin.updateUserById(id, {
      ban_duration: data.is_active ? "none" : "876000h",
    });
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update(profilePatch)
    .eq("id", id);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
