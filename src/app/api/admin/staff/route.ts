import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStaffSchema } from "@/lib/validators/phase1";
import { todayISTDateString } from "@/lib/time";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

export async function GET() {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  const { data: staffRows, error } = await admin
    .from("staff_profiles")
    .select(
      `
      id,
      employee_code,
      department_id,
      shift_id,
      designation,
      appointment_type,
      gender,
      phone,
      address,
      joined_on,
      left_on,
      profile:profiles!inner (
        id,
        email,
        full_name,
        role,
        avatar_path,
        must_change_password,
        is_active,
        deactivated_at,
        created_at,
        updated_at
      ),
      department:departments (id, code, name),
      shift:shifts (id, name, start_time, end_time)
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Load active devices in one query
  const { data: deviceRows } = await admin
    .from("staff_devices")
    .select("id, staff_id, device_label, registered_at, last_used_at")
    .eq("is_active", true);

  const deviceByStaff = new Map(
    (deviceRows ?? []).map((d) => [d.staff_id, d])
  );

  // Batch signed URLs for staff photos in private bucket
  const avatarPaths = (staffRows ?? [])
    .map((s) => {
      const p = Array.isArray(s.profile) ? s.profile[0] : s.profile;
      return p?.avatar_path;
    })
    .filter((p): p is string => Boolean(p));

  const signedUrlMap = new Map<string, string>();
  if (avatarPaths.length > 0) {
    const { data: signed } = await admin.storage
      .from("staff-photos")
      .createSignedUrls(avatarPaths, 3600);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) {
        signedUrlMap.set(item.path, item.signedUrl);
      }
    }
  }

  const items = (staffRows ?? []).map((row) => {
    const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    const department = Array.isArray(row.department) ? row.department[0] : row.department;
    const shift = Array.isArray(row.shift) ? row.shift[0] : row.shift;
    return {
      ...row,
      profile,
      department: department ?? null,
      shift: shift ?? null,
      active_device: deviceByStaff.get(row.id) ?? null,
      avatar_url: profile?.avatar_path ? signedUrlMap.get(profile.avatar_path) ?? null : null,
    };
  });

  return NextResponse.json({ staff: items });
}

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Expected form data." }, { status: 400 });
  }

  const raw = {
    full_name: String(formData.get("full_name") ?? ""),
    email: String(formData.get("email") ?? ""),
    temporary_password: String(formData.get("temporary_password") ?? ""),
    employee_code: String(formData.get("employee_code") ?? ""),
    department_id: String(formData.get("department_id") ?? ""),
    shift_id: String(formData.get("shift_id") ?? ""),
    designation: String(formData.get("designation") ?? ""),
    appointment_type: String(formData.get("appointment_type") ?? "permanent"),
    gender: formData.get("gender") ? String(formData.get("gender")) : null,
    phone: formData.get("phone") ? String(formData.get("phone")) : null,
    address: formData.get("address") ? String(formData.get("address")) : null,
    joined_on: formData.get("joined_on")
      ? String(formData.get("joined_on"))
      : todayISTDateString(),
  };

  const parsed = createStaffSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid staff details." },
      { status: 400 }
    );
  }

  const photo = formData.get("photo");
  let photoFile: File | null = null;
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
    photoFile = photo;
  }

  const admin = createAdminClient();
  const data = parsed.data;

  // 1. Create Auth user with temporary password & auto-confirmed email
  const { data: createdAuth, error: authCreateError } = await admin.auth.admin.createUser({
    email: data.email,
    password: data.temporary_password,
    email_confirm: true,
    user_metadata: { full_name: data.full_name, role: "staff" },
  });

  if (authCreateError || !createdAuth.user) {
    return NextResponse.json(
      { error: authCreateError?.message || "Could not create login account." },
      { status: 400 }
    );
  }

  const userId = createdAuth.user.id;
  let avatarPath: string | null = null;

  try {
    // 2. Upload optional photo to private staff-photos bucket
    if (photoFile) {
      const ext =
        photoFile.type === "image/png"
          ? "png"
          : photoFile.type === "image/webp"
            ? "webp"
            : "jpg";
      const targetPath = `${userId}/avatar.${ext}`;
      const bytes = new Uint8Array(await photoFile.arrayBuffer());
      const { error: uploadError } = await admin.storage
        .from("staff-photos")
        .upload(targetPath, bytes, {
          contentType: photoFile.type,
          upsert: true,
        });
      if (!uploadError) {
        avatarPath = targetPath;
      }
    }

    // 3. Insert profile (must_change_password = true forces change on first login!)
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      email: data.email,
      full_name: data.full_name,
      role: "staff",
      avatar_path: avatarPath,
      must_change_password: true,
      is_active: true,
    });

    if (profileError) {
      throw new Error(profileError.message);
    }

    // 4. Insert staff_profiles
    const { error: staffError } = await admin.from("staff_profiles").insert({
      id: userId,
      employee_code: data.employee_code,
      department_id: data.department_id,
      shift_id: data.shift_id,
      designation: data.designation,
      appointment_type: data.appointment_type,
      gender: data.gender ?? null,
      phone: data.phone || null,
      address: data.address || null,
      joined_on: data.joined_on ?? todayISTDateString(),
    });

    if (staffError) {
      throw new Error(staffError.message);
    }

    return NextResponse.json({ ok: true, id: userId }, { status: 201 });
  } catch (err) {
    // Clean rollback so no orphaned Auth user remains
    if (avatarPath) {
      await admin.storage.from("staff-photos").remove([avatarPath]);
    }
    await admin.auth.admin.deleteUser(userId);
    const message = err instanceof Error ? err.message : "Failed to save staff member.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
