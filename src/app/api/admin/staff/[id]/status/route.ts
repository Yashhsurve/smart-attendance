import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayISTDateString } from "@/lib/time";

const statusSchema = z.object({
  is_active: z.boolean(),
});

/**
 * Soft-deactivate or reactivate a staff account.
 * NEVER hard-deletes staff or their attendance history!
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (id === auth.profile.id) {
    return NextResponse.json(
      { error: "You cannot deactivate your own admin account." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
  }

  const admin = createAdminClient();
  const isActive = parsed.data.is_active;

  // Update Supabase Auth ban status so inactive users cannot obtain new tokens
  const { error: authError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: isActive ? "none" : "876000h",
  });
  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 400 });
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({
      is_active: isActive,
      deactivated_at: isActive ? null : new Date().toISOString(),
    })
    .eq("id", id);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 500 });
  }

  // Keep left_on in sync on staff_profiles when deactivated/reactivated
  await admin
    .from("staff_profiles")
    .update({ left_on: isActive ? null : todayISTDateString() })
    .eq("id", id);

  return NextResponse.json({ ok: true, is_active: isActive });
}
