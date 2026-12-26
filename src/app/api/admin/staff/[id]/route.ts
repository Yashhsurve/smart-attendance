import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateStaffSchema } from "@/lib/validators/phase1";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Expected form data." }, { status: 400 });
  }

  const raw = {
    full_name: String(formData.get("full_name") ?? ""),
    employee_code: String(formData.get("employee_code") ?? ""),
    department_id: String(formData.get("department_id") ?? ""),
    shift_id: String(formData.get("shift_id") ?? ""),
    designation: String(formData.get("designation") ?? ""),
    appointment_type: String(formData.get("appointment_type") ?? "permanent"),
    gender: formData.get("gender") ? String(formData.get("gender")) : null,
    phone: formData.get("phone") ? String(formData.get("phone")) : null,
    address: formData.get("address") ? String(formData.get("address")) : null,
    joined_on: formData.get("joined_on") ? String(formData.get("joined_on")) : undefined,
    left_on: formData.get("left_on") ? String(formData.get("left_on")) : null,
  };

  const parsed = updateStaffSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid staff details." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const data = parsed.data;
  let newAvatarPath: string | undefined;

  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (!ALLOWED_MIME.includes(photo.type)) {
      return NextResponse.json(
        { error: "Photo must be a JPEG, PNG, or WebP image." },
        { status: 400 }
      );
    }
    if (photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Photo must be 2 MB or smaller." },
        { status: 400 }
      );
    }

    const ext =
      photo.type === "image/png"
        ? "png"
        : photo.type === "image/webp"
          ? "webp"
          : "jpg";
    const targetPath = `${id}/avatar.${ext}`;
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const { error: uploadError } = await admin.storage
      .from("staff-photos")
      .upload(targetPath, bytes, {
        contentType: photo.type,
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 400 });
    }
    newAvatarPath = targetPath;
  }

  const profilePatch: { full_name: string; avatar_path?: string } = {
    full_name: data.full_name,
  };
  if (newAvatarPath) profilePatch.avatar_path = newAvatarPath;

  const { error: profileError } = await admin
    .from("profiles")
    .update(profilePatch)
    .eq("id", id);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  const staffPatch = {
    employee_code: data.employee_code,
    department_id: data.department_id,
    shift_id: data.shift_id,
    designation: data.designation,
    appointment_type: data.appointment_type,
    gender: data.gender ?? null,
    phone: data.phone || null,
    address: data.address || null,
    left_on: data.left_on || null,
    ...(data.joined_on ? { joined_on: data.joined_on } : {}),
  };

  const { error: staffError } = await admin
    .from("staff_profiles")
    .update(staffPatch)
    .eq("id", id);

  if (staffError) {
    return NextResponse.json({ error: staffError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
