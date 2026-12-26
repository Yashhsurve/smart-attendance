import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hashDeviceToken,
  signCheckoutConfirmToken,
  verifyCheckoutConfirmToken,
  verifyQrToken,
} from "@/lib/qr";
import { calculateDistanceMeters } from "@/lib/geo";
import { todayISTDateString, formatISTTime } from "@/lib/time";
import { scanRequestSchema } from "@/lib/validators/phase2";

interface MetricsRow {
  status: string;
  late_minutes: number;
  work_minutes: number | null;
  needs_review: boolean;
}

async function logScanEvent(
  admin: ReturnType<typeof createAdminClient>,
  event: {
    staff_id?: string | null;
    kiosk_id?: string | null;
    device_id?: string | null;
    token_nonce?: string | null;
    action: "check_in" | "check_out" | "rejected";
    outcome:
      | "ok"
      | "expired_qr"
      | "invalid_signature"
      | "device_mismatch"
      | "device_bound_to_other_staff"
      | "outside_radius"
      | "poor_gps_accuracy"
      | "duplicate_scan"
      | "already_completed"
      | "inactive_staff"
      | "password_change_required";
    lat?: number | null;
    lng?: number | null;
    accuracy_m?: number | null;
    distance_m?: number | null;
  }
) {
  const { error } = await admin.from("attendance_scan_events").insert({
    staff_id: event.staff_id ?? null,
    kiosk_id: event.kiosk_id ?? null,
    device_id: event.device_id ?? null,
    token_nonce: event.token_nonce ?? null,
    action: event.action,
    outcome: event.outcome,
    lat: event.lat ?? null,
    lng: event.lng ?? null,
    accuracy_m: event.accuracy_m ?? null,
    distance_m: event.distance_m ?? null,
  });
  if (error) {
    console.error("[attendance/scan] Failed to write scan event log:", error);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["staff"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = scanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid scan request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const admin = createAdminClient();
  const staffId = auth.profile.id;
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const headers = { "Cache-Control": "no-store" };

  // Load campus settings
  const { data: settings, error: settingsErr } = await admin
    .from("campus_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (settingsErr || !settings) {
    return NextResponse.json(
      { error: "Campus settings are not configured." },
      { status: 500, headers }
    );
  }

  // Verify staff_profiles row exists
  const { data: staffProfile } = await admin
    .from("staff_profiles")
    .select("id, shift_id, employee_code")
    .eq("id", staffId)
    .maybeSingle();

  if (!staffProfile) {
    return NextResponse.json(
      { error: "Staff profile record not found. Contact your admin." },
      { status: 403, headers }
    );
  }

  // ========================================================================
  // MODE 2: Confirm Check-Out (using short server-signed confirmation token)
  // ========================================================================
  if (parsed.data.mode === "confirm_checkout") {
    const verified = verifyCheckoutConfirmToken(parsed.data.confirmToken, nowMs);
    if (!verified.ok) {
      await logScanEvent(admin, {
        staff_id: staffId,
        action: "rejected",
        outcome: verified.reason,
      });
      return NextResponse.json(
        {
          error:
            verified.reason === "expired_qr"
              ? "Confirmation expired. Please scan the kiosk QR code again to check out."
              : "Invalid check-out confirmation token.",
          outcome: verified.reason,
        },
        { status: 400, headers }
      );
    }

    const payload = verified.payload;
    const deviceHash = hashDeviceToken(parsed.data.deviceToken);

    if (payload.staff_id !== staffId || payload.device_hash !== deviceHash) {
      await logScanEvent(admin, {
        staff_id: staffId,
        kiosk_id: payload.kiosk_id,
        action: "rejected",
        outcome: "device_mismatch",
      });
      return NextResponse.json(
        {
          error: "This confirmation does not match your account or registered device.",
          outcome: "device_mismatch",
        },
        { status: 403, headers }
      );
    }

    // Re-check active device binding (handles mid-day admin device reset cleanly)
    const [{ data: activeDevice }, { data: tokenOwner }] = await Promise.all([
      admin
        .from("staff_devices")
        .select("id, device_token_hash")
        .eq("staff_id", staffId)
        .eq("is_active", true)
        .maybeSingle(),
      admin
        .from("staff_devices")
        .select("id, staff_id")
        .eq("device_token_hash", deviceHash)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (tokenOwner && tokenOwner.staff_id !== staffId) {
      await logScanEvent(admin, {
        staff_id: staffId,
        kiosk_id: payload.kiosk_id,
        device_id: tokenOwner.id,
        action: "rejected",
        outcome: "device_bound_to_other_staff",
      });
      return NextResponse.json(
        {
          error:
            "This phone is already registered to another staff account. Each device can only be used by one staff member.",
          outcome: "device_bound_to_other_staff",
        },
        { status: 403, headers }
      );
    }

    if (activeDevice && activeDevice.device_token_hash !== deviceHash) {
      await logScanEvent(admin, {
        staff_id: staffId,
        kiosk_id: payload.kiosk_id,
        device_id: activeDevice.id,
        action: "rejected",
        outcome: "device_mismatch",
      });
      return NextResponse.json(
        {
          error: "Your registered device changed. Ask your admin if you need a reset.",
          outcome: "device_mismatch",
        },
        { status: 403, headers }
      );
    }

    let boundDeviceId = activeDevice?.id ?? null;
    if (!boundDeviceId) {
      const { data: newlyBound, error: bindErr } = await admin
        .from("staff_devices")
        .insert({
          staff_id: staffId,
          device_token_hash: deviceHash,
          device_label: "Registered phone",
          user_agent: request.headers.get("user-agent") ?? null,
          is_active: true,
          last_used_at: nowIso,
        })
        .select("id")
        .single();
      if (bindErr || !newlyBound) {
        return NextResponse.json(
          { error: "Could not bind your device during check-out. Please try again." },
          { status: 409, headers }
        );
      }
      boundDeviceId = newlyBound.id;
    }

    // Fetch today's open record
    const { data: existing } = await admin
      .from("attendance_records")
      .select("id, shift_id, check_in_at, check_out_at")
      .eq("staff_id", staffId)
      .eq("attendance_date", payload.attendance_date)
      .maybeSingle();

    if (!existing || !existing.check_in_at) {
      return NextResponse.json(
        { error: "No open check-in found for today." },
        { status: 409, headers }
      );
    }

    if (existing.check_out_at) {
      return NextResponse.json(
        {
          error: `You already checked out at ${formatISTTime(existing.check_out_at)}.`,
          outcome: "already_completed",
        },
        { status: 409, headers }
      );
    }

    // Calculate final metrics using Postgres single source of truth
    const { data: metricsData, error: metricsErr } = await admin.rpc(
      "compute_attendance_metrics",
      {
        p_shift_id: existing.shift_id,
        p_attendance_date: payload.attendance_date,
        p_check_in_at: existing.check_in_at,
        p_check_out_at: payload.proposed_check_out_at,
        p_timezone: settings.timezone,
      }
    );

    if (metricsErr || !metricsData?.[0]) {
      console.error("[attendance/scan] compute_attendance_metrics error:", metricsErr);
      return NextResponse.json(
        { error: "Could not calculate shift duration." },
        { status: 500, headers }
      );
    }

    const metrics = metricsData[0] as MetricsRow;

    // Optimistic guard: only update if check_out_at is still NULL
    const { data: updated, error: updateErr } = await admin
      .from("attendance_records")
      .update({
        check_out_at: payload.proposed_check_out_at,
        check_out_kiosk_id: payload.kiosk_id,
        check_out_lat: payload.lat,
        check_out_lng: payload.lng,
        check_out_distance_m: payload.distance_m,
        status: metrics.status,
        late_minutes: metrics.late_minutes,
        work_minutes: metrics.work_minutes,
        needs_review: metrics.needs_review,
      })
      .eq("id", existing.id)
      .is("check_out_at", null)
      .select()
      .maybeSingle();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: "Check-out was already recorded or could not be saved." },
        { status: 409, headers }
      );
    }

    await Promise.all([
      admin
        .from("staff_devices")
        .update({ last_used_at: nowIso })
        .eq("id", boundDeviceId),
      logScanEvent(admin, {
        staff_id: staffId,
        kiosk_id: payload.kiosk_id,
        device_id: boundDeviceId,
        token_nonce: payload.token_nonce,
        action: "check_out",
        outcome: "ok",
        lat: payload.lat,
        lng: payload.lng,
        accuracy_m: payload.accuracy_m,
        distance_m: payload.distance_m,
      }),
    ]);

    return NextResponse.json(
      {
        type: "checked_out",
        checkInAt: updated.check_in_at,
        checkOutAt: updated.check_out_at,
        workMinutes: updated.work_minutes,
        status: updated.status,
        lateMinutes: updated.late_minutes,
        needsReview: updated.needs_review,
        distanceMeters: payload.distance_m,
      },
      { headers }
    );
  }

  // ========================================================================
  // MODE 1: Initial QR Scan (check-in OR check-out preview)
  // ========================================================================
  const { qrToken, deviceToken, deviceLabel, lat, lng, accuracy } = parsed.data;
  const deviceHash = hashDeviceToken(deviceToken);

  // 1. Verify HMAC-signed rotating QR token
  let qrCheck;
  try {
    qrCheck = verifyQrToken(qrToken, {
      graceSeconds: settings.qr_grace_seconds,
      nowMs,
    });
  } catch (err) {
    console.error("[attendance/scan] QR verification error:", err);
    return NextResponse.json(
      { error: "Server QR signing configuration error." },
      { status: 500, headers }
    );
  }

  if (!qrCheck.ok) {
    await logScanEvent(admin, {
      staff_id: staffId,
      action: "rejected",
      outcome: qrCheck.reason,
      lat,
      lng,
      accuracy_m: accuracy,
    });
    return NextResponse.json(
      {
        error:
          qrCheck.reason === "expired_qr"
            ? "This QR code expired. Scan the new code shown on the kiosk screen."
            : "Unrecognized or invalid QR code.",
        outcome: qrCheck.reason,
      },
      { status: 400, headers }
    );
  }

  const qrPayload = qrCheck.payload;

  // 2. Verify kiosk exists and is active
  const { data: kiosk } = await admin
    .from("kiosks")
    .select(
      "id, name, is_active, override_lat, override_lng, override_radius_meters, profile:profiles!inner(is_active)"
    )
    .eq("id", qrPayload.kiosk_id)
    .maybeSingle();

  const kioskProfile = kiosk?.profile
    ? Array.isArray(kiosk.profile)
      ? kiosk.profile[0]
      : kiosk.profile
    : null;

  if (!kiosk || !kiosk.is_active || !kioskProfile?.is_active) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: qrPayload.kiosk_id,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "invalid_signature",
      lat,
      lng,
      accuracy_m: accuracy,
    });
    return NextResponse.json(
      { error: "This kiosk is inactive or unavailable." },
      { status: 403, headers }
    );
  }

  // 3. Strict 1:1 device check (one phone <-> one active staff account)
  const [{ data: myDevice }, { data: tokenOwner }] = await Promise.all([
    admin
      .from("staff_devices")
      .select("id, device_token_hash, device_label")
      .eq("staff_id", staffId)
      .eq("is_active", true)
      .maybeSingle(),
    admin
      .from("staff_devices")
      .select("id, staff_id")
      .eq("device_token_hash", deviceHash)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (tokenOwner && tokenOwner.staff_id !== staffId) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: tokenOwner.id,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "device_bound_to_other_staff",
      lat,
      lng,
      accuracy_m: accuracy,
    });
    return NextResponse.json(
      {
        error:
          "This phone is already registered to another staff account. Each device can only be used by one staff member.",
        outcome: "device_bound_to_other_staff",
      },
      { status: 403, headers }
    );
  }

  if (myDevice && myDevice.device_token_hash !== deviceHash) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice.id,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "device_mismatch",
      lat,
      lng,
      accuracy_m: accuracy,
    });
    return NextResponse.json(
      {
        error: `Please scan from your registered phone (${myDevice.device_label || "previous device"}). Ask your admin to reset your device if you switched phones.`,
        outcome: "device_mismatch",
      },
      { status: 403, headers }
    );
  }

  // 4. Verify GPS accuracy
  if (accuracy > settings.max_gps_accuracy_meters) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice?.id ?? null,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "poor_gps_accuracy",
      lat,
      lng,
      accuracy_m: accuracy,
    });
    return NextResponse.json(
      {
        error: `GPS accuracy is too low (±${Math.round(accuracy)} m; max ±${settings.max_gps_accuracy_meters} m). Step near a window or turn on High Accuracy location.`,
        outcome: "poor_gps_accuracy",
      },
      { status: 400, headers }
    );
  }

  // 5. Verify campus geofence (Haversine formula on server)
  const targetLat = kiosk.override_lat ?? settings.campus_lat;
  const targetLng = kiosk.override_lng ?? settings.campus_lng;
  const allowedRadius = kiosk.override_radius_meters ?? settings.campus_radius_meters;
  const distanceMeters = calculateDistanceMeters(lat, lng, targetLat, targetLng);

  if (distanceMeters > allowedRadius) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice?.id ?? null,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "outside_radius",
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    });
    return NextResponse.json(
      {
        error: `You are ${distanceMeters} m away from campus (allowed radius: ${allowedRadius} m). Move closer and try again.`,
        outcome: "outside_radius",
        distanceMeters,
        allowedRadius,
      },
      { status: 403, headers }
    );
  }

  // 6. Block duplicate reuse of the exact same QR nonce by this same staff member
  const { data: priorSameNonce } = await admin
    .from("attendance_scan_events")
    .select("id")
    .eq("staff_id", staffId)
    .eq("token_nonce", qrPayload.nonce)
    .eq("outcome", "ok")
    .limit(1)
    .maybeSingle();

  if (priorSameNonce) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice?.id ?? null,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "duplicate_scan",
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    });
    return NextResponse.json(
      {
        error: "You already scanned this QR code. Wait for the next code if you need to check out.",
        outcome: "duplicate_scan",
      },
      { status: 409, headers }
    );
  }

  // 7. Server-side date in Asia/Kolkata
  const todayIST = todayISTDateString(now);

  const { data: todayRecord } = await admin
    .from("attendance_records")
    .select("id, shift_id, check_in_at, check_out_at, status, late_minutes")
    .eq("staff_id", staffId)
    .eq("attendance_date", todayIST)
    .maybeSingle();

  // ---- CASE A: First scan today -> CHECK IN ----
  if (!todayRecord) {
    // Bind device now that QR, 1:1 checks, and GPS have all passed!
    let boundDeviceId = myDevice?.id ?? null;
    let deviceNewlyBound = false;

    if (!boundDeviceId) {
      const { data: insertedDevice, error: bindErr } = await admin
        .from("staff_devices")
        .insert({
          staff_id: staffId,
          device_token_hash: deviceHash,
          device_label: deviceLabel || "Registered phone",
          user_agent: request.headers.get("user-agent") ?? null,
          is_active: true,
          last_used_at: nowIso,
        })
        .select("id")
        .single();

      if (bindErr) {
        if (bindErr.code === "23505") {
          return NextResponse.json(
            {
              error:
                "This device or account was just bound in another request. Please try again or contact admin.",
              outcome: "device_bound_to_other_staff",
            },
            { status: 409, headers }
          );
        }
        console.error("[attendance/scan] Device bind error:", bindErr);
        return NextResponse.json(
          { error: "Could not register your device." },
          { status: 500, headers }
        );
      }
      boundDeviceId = insertedDevice.id;
      deviceNewlyBound = true;
    } else {
      await admin
        .from("staff_devices")
        .update({ last_used_at: nowIso })
        .eq("id", boundDeviceId);
    }

    const { data: metricsData, error: metricsErr } = await admin.rpc(
      "compute_attendance_metrics",
      {
        p_shift_id: staffProfile.shift_id,
        p_attendance_date: todayIST,
        p_check_in_at: nowIso,
        p_check_out_at: null,
        p_timezone: settings.timezone,
      }
    );

    if (metricsErr || !metricsData?.[0]) {
      console.error("[attendance/scan] compute_attendance_metrics error:", metricsErr);
      return NextResponse.json(
        { error: "Could not compute attendance status." },
        { status: 500, headers }
      );
    }

    const metrics = metricsData[0] as MetricsRow;

    const { data: insertedRec, error: insertErr } = await admin
      .from("attendance_records")
      .insert({
        staff_id: staffId,
        attendance_date: todayIST,
        shift_id: staffProfile.shift_id,
        check_in_at: nowIso,
        check_in_kiosk_id: kiosk.id,
        check_in_lat: lat,
        check_in_lng: lng,
        check_in_distance_m: distanceMeters,
        status: metrics.status,
        late_minutes: metrics.late_minutes,
        work_minutes: null,
        needs_review: false,
        source: "qr",
      })
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: "You already checked in today.", outcome: "duplicate_scan" },
          { status: 409, headers }
        );
      }
      console.error("[attendance/scan] Insert record error:", insertErr);
      return NextResponse.json(
        { error: "Could not record check-in." },
        { status: 500, headers }
      );
    }

    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: boundDeviceId,
      token_nonce: qrPayload.nonce,
      action: "check_in",
      outcome: "ok",
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    });

    return NextResponse.json(
      {
        type: "checked_in",
        attendanceDate: todayIST,
        checkInAt: insertedRec.check_in_at,
        status: insertedRec.status,
        lateMinutes: insertedRec.late_minutes,
        distanceMeters,
        kioskName: kiosk.name,
        deviceNewlyBound,
      },
      { headers }
    );
  }

  // ---- CASE B: Already checked in AND checked out today ----
  if (todayRecord.check_in_at && todayRecord.check_out_at) {
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice?.id ?? null,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "already_completed",
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    });
    return NextResponse.json(
      {
        error: `Attendance already complete for today (In: ${formatISTTime(todayRecord.check_in_at)}, Out: ${formatISTTime(todayRecord.check_out_at)}).`,
        outcome: "already_completed",
      },
      { status: 409, headers }
    );
  }

  // ---- CASE C: Already checked in, no check-out -> 2-step CONFIRM CHECK-OUT ----
  if (!todayRecord.check_in_at) {
    return NextResponse.json(
      { error: "Today's record has no check-in time. Request a correction from Admin." },
      { status: 409, headers }
    );
  }

  const minGapMs = settings.min_checkout_gap_minutes * 60 * 1000;
  const elapsedMs = nowMs - new Date(todayRecord.check_in_at).getTime();

  if (elapsedMs < minGapMs) {
    const waitMin = Math.max(1, Math.ceil((minGapMs - elapsedMs) / 60000));
    await logScanEvent(admin, {
      staff_id: staffId,
      kiosk_id: kiosk.id,
      device_id: myDevice?.id ?? null,
      token_nonce: qrPayload.nonce,
      action: "rejected",
      outcome: "duplicate_scan",
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    });
    return NextResponse.json(
      {
        error: `You just checked in at ${formatISTTime(todayRecord.check_in_at)}. Wait ${waitMin} min before checking out.`,
        outcome: "duplicate_scan",
      },
      { status: 429, headers }
    );
  }

  // Preview shift calculation BEFORE asking the staff member to confirm
  const { data: previewData, error: previewErr } = await admin.rpc(
    "compute_attendance_metrics",
    {
      p_shift_id: todayRecord.shift_id,
      p_attendance_date: todayIST,
      p_check_in_at: todayRecord.check_in_at,
      p_check_out_at: nowIso,
      p_timezone: settings.timezone,
    }
  );

  if (previewErr || !previewData?.[0]) {
    console.error("[attendance/scan] Preview metrics error:", previewErr);
    return NextResponse.json(
      { error: "Could not preview check-out duration." },
      { status: 500, headers }
    );
  }

  const preview = previewData[0] as MetricsRow;
  const confirm = signCheckoutConfirmToken(
    {
      staff_id: staffId,
      device_hash: deviceHash,
      kiosk_id: kiosk.id,
      token_nonce: qrPayload.nonce,
      attendance_date: todayIST,
      proposed_check_out_at: nowIso,
      lat,
      lng,
      accuracy_m: accuracy,
      distance_m: distanceMeters,
    },
    60,
    nowMs
  );

  return NextResponse.json(
    {
      type: "confirm_checkout",
      confirmToken: confirm.token,
      expiresInSeconds: confirm.expiresInSeconds,
      checkInAt: todayRecord.check_in_at,
      proposedCheckOutAt: nowIso,
      workMinutes: preview.work_minutes,
      previewStatus: preview.status,
      needsReview: preview.needs_review,
      distanceMeters,
      kioskName: kiosk.name,
    },
    { headers }
  );
}
