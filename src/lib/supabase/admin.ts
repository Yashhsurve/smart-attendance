import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client using the new Secret Key (SUPABASE_SECRET_KEY).
 * NEVER import this file in a Client Component!
 * Bypasses RLS, so always verify user auth, role, is_active, and
 * must_change_password BEFORE calling privileged operations.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local"
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
