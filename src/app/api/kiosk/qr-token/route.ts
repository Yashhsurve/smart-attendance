import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { signQrToken } from "@/lib/qr";

export async function GET() {
  const auth = await requireApiUser({ roles: ["kiosk"] });
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  const [{ data: kiosk, error: kioskErr }, { data: settings, error: settingsErr }] =
    await Promise.all([
      admin
        .from("kiosks")
        .select("id, kiosk_code, name, is_active")
        .eq("id", auth.profile.id)
        .maybeSingle(),
      admin
        .from("campus_settings")
        .select("college_name, qr_rotation_seconds, qr_grace_seconds, timezone")
        .eq("id", 1)
        .maybeSingle(),
    ]);

  if (kioskErr || settingsErr) {
    console.error("[kiosk/qr-token] Database error:", kioskErr ?? settingsErr);
    return NextResponse.json(
      { error: "Failed to load kiosk configuration." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!kiosk || !kiosk.is_active) {
    return NextResponse.json(
      { error: "This kiosk display is deactivated or not configured." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rotationSeconds = settings?.qr_rotation_seconds ?? 30;
  const nowMs = Date.now();

  let signed;
  try {
    signed = signQrToken({
      kioskId: kiosk.id,
      rotationSeconds,
      nowMs,
      context: "staff",
    });
  } catch (err) {
    console.error("[kiosk/qr-token] Signing error:", err);
    return NextResponse.json(
      {
        error:
          "QR_SIGNING_SECRET is missing or too short in .env.local (min 16 characters).",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Update kiosk heartbeat timestamp
  await admin
    .from("kiosks")
    .update({ last_heartbeat_at: new Date(nowMs).toISOString() })
    .eq("id", kiosk.id);

  return NextResponse.json(
    {
      token: signed.token,
      serverNowMs: signed.serverNowMs,
      issuedAtMs: signed.issuedAtMs,
      expiresAtMs: signed.expiresAtMs,
      rotationSeconds,
      kioskCode: kiosk.kiosk_code,
      kioskName: kiosk.name,
      collegeName: settings?.college_name ?? "Smart College Campus",
      timezone: settings?.timezone ?? "Asia/Kolkata",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
