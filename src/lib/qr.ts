import "server-only";
import crypto from "crypto";

export interface QrTokenPayload {
  v: 1;
  context: "staff" | "lecture";
  kiosk_id: string;
  session_id: string | null;
  slot: number;
  iat: number;
  exp: number;
  nonce: string;
}

export interface CheckoutConfirmPayload {
  v: 1;
  kind: "checkout_confirm";
  staff_id: string;
  device_hash: string;
  kiosk_id: string;
  token_nonce: string;
  attendance_date: string;
  proposed_check_out_at: string;
  lat: number;
  lng: number;
  accuracy_m: number;
  distance_m: number;
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "Missing or too-short QR_SIGNING_SECRET in .env.local (use at least 16 random characters)."
    );
  }
  return secret;
}

function signEncoded(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");
}

function verifyEncoded(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expected = signEncoded(encodedPayload);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  return encodedPayload;
}

export function hashDeviceToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function signQrToken(params: {
  kioskId: string;
  rotationSeconds: number;
  nowMs?: number;
  context?: "staff" | "lecture";
  sessionId?: string | null;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const slot = Math.floor(nowSec / params.rotationSeconds);
  const expSec = nowSec + params.rotationSeconds;

  const payload: QrTokenPayload = {
    v: 1,
    context: params.context ?? "staff",
    kiosk_id: params.kioskId,
    session_id: params.sessionId ?? null,
    slot,
    iat: nowSec,
    exp: expSec,
    nonce: crypto.randomBytes(12).toString("base64url"),
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const token = `${encoded}.${signEncoded(encoded)}`;

  return {
    token,
    payload,
    serverNowMs: nowMs,
    issuedAtMs: nowSec * 1000,
    expiresAtMs: expSec * 1000,
  };
}

export type VerifyQrResult =
  | { ok: true; payload: QrTokenPayload }
  | { ok: false; reason: "invalid_signature" | "expired_qr" };

export function verifyQrToken(
  token: string,
  options: { graceSeconds: number; nowMs?: number }
): VerifyQrResult {
  const encoded = verifyEncoded(token);
  if (!encoded) {
    return { ok: false, reason: "invalid_signature" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid_signature" };
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as QrTokenPayload).v !== 1 ||
    (parsed as QrTokenPayload).context !== "staff" ||
    typeof (parsed as QrTokenPayload).kiosk_id !== "string" ||
    typeof (parsed as QrTokenPayload).exp !== "number" ||
    typeof (parsed as QrTokenPayload).iat !== "number" ||
    typeof (parsed as QrTokenPayload).nonce !== "string"
  ) {
    return { ok: false, reason: "invalid_signature" };
  }

  const payload = parsed as QrTokenPayload;
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);

  if (nowSec < payload.iat - 5) {
    return { ok: false, reason: "invalid_signature" };
  }
  if (nowSec > payload.exp + options.graceSeconds) {
    return { ok: false, reason: "expired_qr" };
  }

  return { ok: true, payload };
}

export function signCheckoutConfirmToken(
  input: Omit<CheckoutConfirmPayload, "v" | "kind" | "iat" | "exp">,
  ttlSeconds = 60,
  nowMs = Date.now()
): { token: string; expiresInSeconds: number } {
  const nowSec = Math.floor(nowMs / 1000);
  const payload: CheckoutConfirmPayload = {
    v: 1,
    kind: "checkout_confirm",
    ...input,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return {
    token: `${encoded}.${signEncoded(encoded)}`,
    expiresInSeconds: ttlSeconds,
  };
}

export type VerifyConfirmResult =
  | { ok: true; payload: CheckoutConfirmPayload }
  | { ok: false; reason: "invalid_signature" | "expired_qr" };

export function verifyCheckoutConfirmToken(
  token: string,
  nowMs = Date.now()
): VerifyConfirmResult {
  const encoded = verifyEncoded(token);
  if (!encoded) {
    return { ok: false, reason: "invalid_signature" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid_signature" };
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as CheckoutConfirmPayload).v !== 1 ||
    (parsed as CheckoutConfirmPayload).kind !== "checkout_confirm" ||
    typeof (parsed as CheckoutConfirmPayload).staff_id !== "string" ||
    typeof (parsed as CheckoutConfirmPayload).device_hash !== "string" ||
    typeof (parsed as CheckoutConfirmPayload).kiosk_id !== "string" ||
    typeof (parsed as CheckoutConfirmPayload).exp !== "number"
  ) {
    return { ok: false, reason: "invalid_signature" };
  }

  const payload = parsed as CheckoutConfirmPayload;
  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec > payload.exp) {
    return { ok: false, reason: "expired_qr" };
  }

  return { ok: true, payload };
}
