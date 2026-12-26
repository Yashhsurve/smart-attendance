import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/auth";

/**
 * Checks the currently signed-in user's profile row from the server so that
 * any Postgres error (e.g., 42501 permission denied) is logged clearly in the
 * server terminal instead of being misreported as "No app profile was found".
 */
export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase keys are not configured in .env.local.", code: "SETUP" },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    if (authError) {
      console.error("[auth/profile-status] auth.getUser error:", {
        message: authError.message,
        status: authError.status,
      });
    }
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[auth/profile-status] Database error reading public.profiles:", {
      userId: user.id,
      code: profileError.code,
      message: profileError.message,
      details: profileError.details,
      hint: profileError.hint,
    });
    return NextResponse.json(
      {
        error: `Database error (${profileError.code ?? "UNKNOWN"}): ${profileError.message}`,
        code: profileError.code ?? "DB_ERROR",
      },
      { status: 500 }
    );
  }

  if (!profile) {
    console.error("[auth/profile-status] No row found in public.profiles for user:", user.id);
    return NextResponse.json(
      {
        error: "No app profile row was found for this login.",
        code: "NO_PROFILE",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ profile });
}
