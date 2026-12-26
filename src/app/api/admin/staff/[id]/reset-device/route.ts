import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { resetDeviceSchema } from "@/lib/validators/phase1";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = resetDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Provide a reset reason." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: revoked, error } = await admin
    .from("staff_devices")
    .update({
      is_active: false,
      revoked_at: new Date().toISOString(),
      revoked_by: auth.profile.id,
      revoke_reason: parsed.data.reason,
    })
    .eq("staff_id", id)
    .eq("is_active", true)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!revoked || revoked.length === 0) {
    return NextResponse.json(
      { error: "This staff member does not currently have a registered device." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, revokedCount: revoked.length });
}
