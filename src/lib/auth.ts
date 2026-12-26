import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin/dashboard";
    case "kiosk":
      return "/kiosk";
    case "staff":
      return "/staff";
    default:
      return "/login";
  }
}

export async function getSessionProfile(): Promise<{
  userId: string;
  profile: Profile;
} | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[auth] Database error reading public.profiles:", {
      userId: user.id,
      code: profileError.code,
      message: profileError.message,
      details: profileError.details,
      hint: profileError.hint,
    });
    return null;
  }

  if (!profile) {
    console.error("[auth] No row found in public.profiles for user:", user.id);
    return null;
  }

  return { userId: user.id, profile: profile as Profile };
}

/**
 * Page guard: ensures user is signed in, active, has changed temp password,
 * and matches allowed roles.
 */
export async function requirePageRole(allowedRoles: UserRole[]): Promise<Profile> {
  const session = await getSessionProfile();

  if (!session) {
    redirect("/login");
  }

  const { profile } = session;

  if (!profile.is_active) {
    redirect("/login?error=inactive");
  }

  if (profile.must_change_password) {
    redirect("/change-password");
  }

  if (!allowedRoles.includes(profile.role)) {
    redirect(getRoleHomePath(profile.role));
  }

  return profile;
}

interface ApiAuthOptions {
  allowPasswordChangePending?: boolean;
  roles?: UserRole[];
}

type ApiAuthResult =
  | { ok: true; profile: Profile }
  | { ok: false; response: NextResponse };

/**
 * Universal API route guard.
 * Rejects unauthenticated, inactive, and must_change_password=true callers
 * (except /api/auth/change-password which opts in via allowPasswordChangePending).
 */
export async function requireApiUser(options: ApiAuthOptions = {}): Promise<ApiAuthResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase is not configured yet. Add keys to .env.local." },
        { status: 503 }
      ),
    };
  }

  const session = await getSessionProfile();

  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Please sign in first." }, { status: 401 }),
    };
  }

  const { profile } = session;

  if (!profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Your account has been deactivated. Contact the admin." },
        { status: 403 }
      ),
    };
  }

  if (profile.must_change_password && !options.allowPasswordChangePending) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You must change your temporary password before continuing." },
        { status: 403 }
      ),
    };
  }

  if (options.roles && !options.roles.includes(profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, profile };
}
