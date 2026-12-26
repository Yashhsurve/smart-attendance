"use client";

/**
 * Single shared device token key for the ENTIRE browser/device.
 * Intentionally NOT keyed by user ID so that if a second staff account logs in
 * on the same phone, the server sees the exact same token and enforces the
 * 1:1 device <-> staff rule.
 */
const SHARED_DEVICE_TOKEN_KEY = "sa_shared_device_token_v1";

function generateRandomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getOrCreateSharedDeviceToken(): string {
  if (typeof window === "undefined") {
    throw new Error("Device token can only be accessed in the browser.");
  }

  let existing: string | null = null;
  try {
    existing = window.localStorage.getItem(SHARED_DEVICE_TOKEN_KEY);
  } catch {
    // Fallback handled below if storage is unavailable
  }

  if (existing && existing.length >= 32) {
    return existing;
  }

  const created = generateRandomToken();
  try {
    window.localStorage.setItem(SHARED_DEVICE_TOKEN_KEY, created);
  } catch {
    // Browser blocked storage — server still receives a token but won't persist across reloads
  }
  return created;
}

export function getDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Unknown Device";
  const ua = navigator.userAgent;

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";

  let os = "Device";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X/i.test(ua)) os = "Mac";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} on ${os}`;
}
