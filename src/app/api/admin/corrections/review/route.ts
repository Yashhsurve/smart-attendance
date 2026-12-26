import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewCorrectionRequestSchema } from "@/lib/validators/phase3";

/**
 * Approves or rejects a staff attendance correction via the atomic Postgres
 * RPC `review_attendance_correction`, updating attendance_records and writing
 * attendance_audit_logs in a single database transaction.
 */
export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = reviewCorrectionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("review_attendance_correction", {
    p_correction_id: parsed.data.correction_id,
    p_actor_id: auth.profile.id,
    p_decision: parsed.data.decision,
    p_review_comment: parsed.data.review_comment || null,
  });

  if (error) {
    console.error("[admin/corrections/review] RPC error:", error);
    return NextResponse.json(
      { error: error.message || "Could not review correction request." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, correction: data });
}
