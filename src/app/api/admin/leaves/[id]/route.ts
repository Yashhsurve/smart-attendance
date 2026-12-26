import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewDecisionSchema } from "@/lib/validators/phase3";

/**
 * Approves or rejects a leave request via the atomic Postgres RPC
 * `review_leave_request`, so the status update and audit log entry
 * succeed or fail together in a single database transaction.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = reviewDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("review_leave_request", {
    p_leave_id: id,
    p_actor_id: auth.profile.id,
    p_decision: parsed.data.decision,
    p_review_comment: parsed.data.review_comment || null,
  });

  if (error) {
    console.error("[admin/leaves] review_leave_request error:", error);
    return NextResponse.json(
      { error: error.message || "Could not review leave request." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, leave: data });
}
