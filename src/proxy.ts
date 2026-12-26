import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function getHomeForRole(role: string): string {
  if (role === "admin") return "/admin/dashboard";
  if (role === "kiosk") return "/kiosk";
  if (role === "staff") return "/staff";
  return "/login";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // Allow login page cleanly if Supabase env vars are not set yet
  if (!url || !key) {
    if (pathname === "/login") return NextResponse.next();
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/staff") ||
      pathname.startsWith("/kiosk") ||
      pathname === "/change-password"
    ) {
      return NextResponse.redirect(new URL("/login?error=setup", request.url));
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isProtectedPage =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/staff") ||
    pathname.startsWith("/kiosk") ||
    pathname === "/change-password";

  if (!user) {
    if (isProtectedPage) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  // Authenticated user: read own profile (allowed even while inactive or must_change_password=true)
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[proxy] Database error reading public.profiles:", {
      userId: user.id,
      code: profileError.code,
      message: profileError.message,
      details: profileError.details,
      hint: profileError.hint,
    });
    if (pathname !== "/login") {
      return NextResponse.redirect(new URL("/login?error=db_error", request.url));
    }
    return response;
  }

  if (!profile) {
    console.error("[proxy] No row found in public.profiles for user:", user.id);
    if (pathname !== "/login") {
      return NextResponse.redirect(new URL("/login?error=no_profile", request.url));
    }
    return response;
  }

  // Inactive accounts are blocked everywhere
  if (!profile.is_active) {
    if (pathname !== "/login") {
      const redirectRes = NextResponse.redirect(
        new URL("/login?error=inactive", request.url)
      );
      return redirectRes;
    }
    return response;
  }

  // Users with must_change_password = true may only visit /change-password
  if (profile.must_change_password) {
    if (pathname !== "/change-password") {
      return NextResponse.redirect(new URL("/change-password", request.url));
    }
    return response;
  }

  // Already active and password changed -> redirect away from /login, /change-password, and /
  if (pathname === "/login" || pathname === "/change-password" || pathname === "/") {
    return NextResponse.redirect(new URL(getHomeForRole(profile.role), request.url));
  }

  // Role boundary checks
  if (pathname.startsWith("/admin") && profile.role !== "admin") {
    return NextResponse.redirect(new URL(getHomeForRole(profile.role), request.url));
  }
  if (pathname.startsWith("/staff") && profile.role !== "staff") {
    return NextResponse.redirect(new URL(getHomeForRole(profile.role), request.url));
  }
  if (pathname.startsWith("/kiosk") && profile.role !== "kiosk") {
    return NextResponse.redirect(new URL(getHomeForRole(profile.role), request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
