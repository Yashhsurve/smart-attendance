import { NextResponse } from "next/server";
import { requireApiUser, getRoleHomePath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { changePasswordSchema } from "@/lib/validators/phase1";

export async function POST(request: Request) {
  // ONLY route allowed while must_change_password = true (still rejects inactive users!)
  const auth = await requireApiUser({ allowPasswordChangePending: true });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password input." },
      { status: 400 }
    );
  }

  // Update password via the user's own session so cookies remain smooth
  const supabase = await createClient();
  const { error: updateAuthError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateAuthError) {
    return NextResponse.json(
      { error: updateAuthError.message || "Could not update password." },
      { status: 400 }
    );
  }

  // Clear must_change_password strictly server-side using SUPABASE_SECRET_KEY
  const admin = createAdminClient();
  const { error: profileError } = await admin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", auth.profile.id);

  if (profileError) {
    return NextResponse.json(
      { error: "Password updated, but failed to clear first-login flag. Please contact admin." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    redirectTo: getRoleHomePath(auth.profile.role),
  });
}
