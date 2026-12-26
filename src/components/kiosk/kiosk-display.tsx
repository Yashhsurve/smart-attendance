"use client";

import * as React from "react";
import QRCode from "qrcode";
import { AlertCircle, Monitor, RefreshCw, ShieldCheck, Sun, Wifi, WifiOff } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface KioskDisplayProps {
  initialKioskName: string;
  initialKioskCode: string;
  initialCollegeName: string;
  initialRotationSeconds: number;
}

interface TokenResponse {
  token: string;
  serverNowMs: number;
  issuedAtMs: number;
  expiresAtMs: number;
  rotationSeconds: number;
  kioskCode: string;
  kioskName: string;
  collegeName: string;
  timezone: string;
}

export function KioskDisplay({
  initialKioskName,
  initialKioskCode,
  initialCollegeName,
  initialRotationSeconds,
}: KioskDisplayProps) {
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [kioskName, setKioskName] = React.useState(initialKioskName);
  const [kioskCode, setKioskCode] = React.useState(initialKioskCode);
  const [collegeName, setCollegeName] = React.useState(initialCollegeName);
  const [rotationSeconds, setRotationSeconds] = React.useState(initialRotationSeconds);

  const [expiresAtMs, setExpiresAtMs] = React.useState<number>(0);
  const [clockOffsetMs, setClockOffsetMs] = React.useState<number>(0);
  const [remainingSec, setRemainingSec] = React.useState<number>(initialRotationSeconds);
  const [serverClock, setServerClock] = React.useState<string>("--:--:--");
  const [serverDate, setServerDate] = React.useState<string>("");

  const [online, setOnline] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [wakeLockActive, setWakeLockActive] = React.useState(false);

  const fetchingRef = React.useRef(false);

  const fetchNextToken = React.useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const res = await fetch("/api/kiosk/qr-token", { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as
        | (TokenResponse & { error?: string })
        | null;

      if (!res.ok || !data?.token) {
        setError(data?.error || "Unable to fetch QR token from server.");
        setOnline(false);
        return;
      }

      const dataUrl = await QRCode.toDataURL(data.token, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 520,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });

      const localNow = Date.now();
      setClockOffsetMs(data.serverNowMs - localNow);
      setExpiresAtMs(data.expiresAtMs);
      setRotationSeconds(data.rotationSeconds);
      setRemainingSec(Math.max(0, Math.ceil((data.expiresAtMs - data.serverNowMs) / 1000)));
      setKioskName(data.kioskName);
      setKioskCode(data.kioskCode);
      setCollegeName(data.collegeName);
      setQrDataUrl(dataUrl);
      setError(null);
      setOnline(true);
    } catch {
      setError("Network connection lost. Retrying automatically...");
      setOnline(false);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, []);

  // Fetch initial token
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchNextToken();
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchNextToken]);

  // Keep server clock (IST) and countdown ring ticking every 250ms
  React.useEffect(() => {
    const timeFmt = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    const dateFmt = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const interval = window.setInterval(() => {
      const serverNow = Date.now() + clockOffsetMs;
      setServerClock(timeFmt.format(new Date(serverNow)));
      setServerDate(dateFmt.format(new Date(serverNow)));

      if (expiresAtMs > 0) {
        const left = Math.max(0, Math.ceil((expiresAtMs - serverNow) / 1000));
        setRemainingSec(left);
        if (serverNow >= expiresAtMs - 1000) {
          void fetchNextToken();
        }
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [clockOffsetMs, expiresAtMs, fetchNextToken]);

  // Retry automatically while offline/error
  React.useEffect(() => {
    if (online && !error) return;
    const retry = window.setInterval(() => {
      void fetchNextToken();
    }, 5000);
    return () => window.clearInterval(retry);
  }, [online, error, fetchNextToken]);

  // Keep tablet screen awake using Screen Wake Lock API (when supported)
  React.useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    let active = true;

    async function requestWakeLock() {
      try {
        if ("wakeLock" in navigator) {
          sentinel = await navigator.wakeLock.request("screen");
          if (active) setWakeLockActive(true);
          sentinel.addEventListener("release", () => {
            if (active) setWakeLockActive(false);
          });
        }
      } catch {
        if (active) setWakeLockActive(false);
      }
    }

    void requestWakeLock();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      if (sentinel) void sentinel.release().catch(() => {});
    };
  }, []);

  const progress =
    rotationSeconds > 0 ? Math.min(1, Math.max(0, remainingSec / rotationSeconds)) : 0;
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);

  return (
    <main className="flex min-h-screen flex-col bg-gradient-to-br from-background via-background to-accent/30">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b bg-background/80 px-6 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Monitor className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight">{collegeName}</h1>
            <p className="truncate text-xs text-muted-foreground">
              {kioskName} · <span className="font-mono">{kioskCode}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={online ? "success" : "destructive"} className="hidden sm:inline-flex">
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {online ? "Live" : "Reconnecting"}
          </Badge>
          {wakeLockActive && (
            <Badge variant="outline" className="hidden md:inline-flex">
              <Sun className="h-3 w-3" />
              Screen Awake
            </Badge>
          )}
          <ThemeToggle />
          <SignOutButton label="Sign out" variant="outline" size="sm" />
        </div>
      </header>

      {/* Main Centered QR Display */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="space-y-1">
          <p className="font-mono text-4xl font-bold tracking-tight sm:text-5xl">
            {serverClock}
          </p>
          <p className="text-sm text-muted-foreground">
            {serverDate ? `${serverDate} · Asia/Kolkata (IST)` : "Syncing server time..."}
          </p>
        </div>

        <Card className="w-full max-w-md border-2 p-6 shadow-lg">
          <div className="mx-auto flex aspect-square w-full max-w-[340px] items-center justify-center rounded-2xl border bg-white p-3 shadow-inner">
            {loading && !qrDataUrl ? (
              <div className="flex flex-col items-center gap-2 text-slate-500">
                <RefreshCw className="h-8 w-8 animate-spin" />
                <span className="text-sm">Generating secure QR...</span>
              </div>
            ) : error && !qrDataUrl ? (
              <div className="flex flex-col items-center gap-2 p-4 text-red-600">
                <AlertCircle className="h-10 w-10" />
                <p className="text-sm font-medium">{error}</p>
              </div>
            ) : qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="Rotating Staff Attendance QR Code"
                className="h-full w-full object-contain"
              />
            ) : null}
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 px-2">
            <div className="flex items-center gap-3">
              <div className="relative h-14 w-14 shrink-0">
                <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
                  <circle
                    cx="28"
                    cy="28"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    className="text-muted"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={strokeDashoffset}
                    className={
                      remainingSec <= 5
                        ? "text-amber-500 transition-all duration-200"
                        : "text-primary transition-all duration-200"
                    }
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold">
                  {remainingSec}s
                </span>
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold">Auto-refreshing QR</p>
                <p className="text-xs text-muted-foreground">
                  New signed code every {rotationSeconds} seconds
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="icon"
              onClick={() => void fetchNextToken()}
              title="Refresh QR now"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {error && qrDataUrl && (
            <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </Card>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>
            Scan with your logged-in staff phone inside campus radius. Screenshots expire automatically.
          </span>
        </div>
      </div>
    </main>
  );
}
