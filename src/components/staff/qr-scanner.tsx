"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { getDeviceLabel, getOrCreateSharedDeviceToken } from "@/lib/device";
import { formatDuration, formatISTTime } from "@/lib/time";
import { STATUS_META } from "@/lib/attendance";
import type { AttendanceStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ScanSuccessState =
  | {
      type: "checked_in";
      checkInAt: string;
      status: AttendanceStatus;
      lateMinutes: number;
      distanceMeters: number;
      kioskName: string;
      deviceNewlyBound: boolean;
    }
  | {
      type: "checked_out";
      checkInAt: string;
      checkOutAt: string;
      workMinutes: number | null;
      status: AttendanceStatus;
      needsReview: boolean;
      distanceMeters: number;
    };

interface CheckoutConfirmState {
  confirmToken: string;
  expiresInSeconds: number;
  checkInAt: string;
  proposedCheckOutAt: string;
  workMinutes: number | null;
  previewStatus: AttendanceStatus;
  needsReview: boolean;
  distanceMeters: number;
  kioskName: string;
}

export function QrScanner() {
  const scannerContainerId = "sa-qr-reader";
  const scannerRef = React.useRef<Html5Qrcode | null>(null);
  const busyRef = React.useRef(false);
  const gpsPromiseRef = React.useRef<Promise<{
    lat: number;
    lng: number;
    accuracy: number;
  }> | null>(null);

  const [cameraState, setCameraState] = React.useState<"starting" | "ready" | "error">(
    "starting"
  );
  const [cameraError, setCameraError] = React.useState<string | null>(null);

  const [gps, setGps] = React.useState<{
    status: "fetching" | "retrying" | "ready" | "error";
    lat?: number;
    lng?: number;
    accuracy?: number;
    error?: string;
  }>({ status: "fetching" });

  const gpsRef = React.useRef(gps);
  React.useEffect(() => {
    gpsRef.current = gps;
  }, [gps]);

  const [processing, setProcessing] = React.useState(false);
  const [resultError, setResultError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<ScanSuccessState | null>(null);

  const [checkoutConfirm, setCheckoutConfirm] = React.useState<CheckoutConfirmState | null>(
    null
  );
  const [confirming, setConfirming] = React.useState(false);

  const requestPositionOnce = React.useCallback(
    (options: PositionOptions): Promise<{ lat: number; lng: number; accuracy: number }> => {
      return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            });
          },
          (err) => reject(err),
          options
        );
      });
    },
    []
  );

  const fetchLocation = React.useCallback((): Promise<{
    lat: number;
    lng: number;
    accuracy: number;
  }> => {
    // Reuse an in-flight GPS lookup so scanning during warm-up waits cleanly
    if (gpsPromiseRef.current) {
      return gpsPromiseRef.current;
    }

    const promise = (async () => {
      if (!navigator.geolocation) {
        const msg = "GPS location is not supported on this browser.";
        setGps({ status: "error", error: msg });
        throw new Error(msg);
      }

      setGps((prev) => ({ ...prev, status: "fetching", error: undefined }));

      try {
        // Attempt 1: generous 25s timeout for first cold GPS lock on phones
        const coords = await requestPositionOnce({
          enableHighAccuracy: true,
          timeout: 25000,
          maximumAge: 15000,
        });
        setGps({ status: "ready", ...coords });
        return coords;
      } catch (firstErr) {
        const geoErr = firstErr as GeolocationPositionError;

        // If location timed out, retry once automatically
        if (geoErr?.code === 3 /* TIMEOUT */) {
          setGps((prev) => ({ ...prev, status: "retrying", error: undefined }));
          try {
            const retryCoords = await requestPositionOnce({
              enableHighAccuracy: true,
              timeout: 20000,
              maximumAge: 30000,
            });
            setGps({ status: "ready", ...retryCoords });
            return retryCoords;
          } catch (retryErr) {
            const rErr = retryErr as GeolocationPositionError;
            const msg =
              rErr?.code === 1
                ? "Location permission denied. Allow GPS access in your browser settings."
                : rErr?.code === 3
                  ? "Location (GPS) timed out twice. Make sure Location Services are ON, move near a window or open sky, and tap Retry."
                  : `Location error: ${rErr?.message || "Could not get GPS position."}`;
            setGps({ status: "error", error: msg });
            throw new Error(msg);
          }
        }

        const msg =
          geoErr?.code === 1
            ? "Location permission denied. Allow GPS access in your browser settings."
            : geoErr?.code === 2
              ? "Location unavailable. Turn ON GPS/Location Services on your phone and try again."
              : `Location error: ${geoErr?.message || "Could not get GPS position."}`;
        setGps({ status: "error", error: msg });
        throw new Error(msg);
      } finally {
        gpsPromiseRef.current = null;
      }
    })();

    gpsPromiseRef.current = promise;
    return promise;
  }, [requestPositionOnce]);

  const stopCamera = React.useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors during unmount/stop
    } finally {
      scannerRef.current = null;
    }
  }, []);

  const handleDecodedToken = React.useCallback(
    async (decodedText: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setProcessing(true);
      setResultError(null);

      // Pause scanning cleanly so the same QR is not posted repeatedly
      try {
        scannerRef.current?.pause(true);
      } catch {
        // ignore if already paused
      }

      try {
        let coords: { lat: number; lng: number; accuracy: number };
        const current = gpsRef.current;
        if (
          current.status === "ready" &&
          current.lat !== undefined &&
          current.lng !== undefined &&
          current.accuracy !== undefined
        ) {
          coords = { lat: current.lat, lng: current.lng, accuracy: current.accuracy };
        } else {
          coords = await fetchLocation();
        }

        const deviceToken = getOrCreateSharedDeviceToken();
        const deviceLabel = getDeviceLabel();

        const res = await fetch("/api/attendance/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "scan",
            qrToken: decodedText.trim(),
            deviceToken,
            deviceLabel,
            lat: coords.lat,
            lng: coords.lng,
            accuracy: coords.accuracy,
          }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok) {
          setResultError(data?.error || "Scan rejected. Please try again.");
          return;
        }

        if (data.type === "confirm_checkout") {
          setCheckoutConfirm(data as CheckoutConfirmState);
          return;
        }

        if (data.type === "checked_in") {
          await stopCamera();
          setSuccess(data as ScanSuccessState);
          return;
        }
      } catch (err) {
        setResultError(
          err instanceof Error ? err.message : "Could not process scan. Try again."
        );
      } finally {
        setProcessing(false);
        // Only unlock busyRef if we aren't holding the confirm modal or final success screen
      }
    },
    [fetchLocation, stopCamera]
  );

  const resumeScanning = React.useCallback(() => {
    setResultError(null);
    setCheckoutConfirm(null);
    busyRef.current = false;
    try {
      scannerRef.current?.resume();
    } catch {
      // ignore
    }
  }, []);

  const handleConfirmCheckout = React.useCallback(async () => {
    if (!checkoutConfirm) return;
    setConfirming(true);
    try {
      const deviceToken = getOrCreateSharedDeviceToken();
      const res = await fetch("/api/attendance/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "confirm_checkout",
          confirmToken: checkoutConfirm.confirmToken,
          deviceToken,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setCheckoutConfirm(null);
        setResultError(data?.error || "Could not complete check-out.");
        return;
      }

      setCheckoutConfirm(null);
      await stopCamera();
      setSuccess(data as ScanSuccessState);
    } catch {
      setCheckoutConfirm(null);
      setResultError("Network error while confirming check-out.");
    } finally {
      setConfirming(false);
    }
  }, [checkoutConfirm, stopCamera]);

  const startCamera = React.useCallback(async () => {
    setCameraState("starting");
    setCameraError(null);
    busyRef.current = false;

    await stopCamera();

    try {
      const instance = new Html5Qrcode(scannerContainerId);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: "environment" },
        {
          fps: 10,
          aspectRatio: 1.0,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(160, Math.floor(minEdge * 0.8));
            return { width: size, height: size };
          },
        },
        (decodedText) => {
          void handleDecodedToken(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      setCameraState("ready");
    } catch (err) {
      setCameraState("error");
      const msg =
        err instanceof Error
          ? err.message
          : "Camera permission denied or camera unavailable.";
      setCameraError(
        `${msg} Make sure you opened this app over HTTPS (or localhost) and allowed camera permission.`
      );
    }
  }, [handleDecodedToken, stopCamera]);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchLocation().catch(() => {});
      void startCamera();
    }, 0);

    return () => {
      window.clearTimeout(t);
      void stopCamera();
    };
  }, [fetchLocation, startCamera, stopCamera]);

  // Success Screen
  if (success) {
    const meta = STATUS_META[success.status] ?? { label: success.status, variant: "default" as const };
    return (
      <Card className="text-center">
        <CardHeader className="items-center space-y-3">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <CardTitle className="text-xl">
              {success.type === "checked_in"
                ? "Check-In Recorded!"
                : "Check-Out Recorded!"}
            </CardTitle>
            <CardDescription className="mt-1">
              Server time (Asia/Kolkata) verified · {success.distanceMeters} m from campus
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-center">
            <Badge variant={meta.variant} className="text-sm px-3 py-1">
              {meta.label}
            </Badge>
          </div>

          {success.type === "checked_in" ? (
            <div className="space-y-2 rounded-lg bg-muted/50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Check-In Time</span>
                <span className="font-mono font-semibold">
                  {formatISTTime(success.checkInAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kiosk</span>
                <span className="font-medium">{success.kioskName}</span>
              </div>
              {success.lateMinutes > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400">
                  <span>Late by</span>
                  <span className="font-semibold">{success.lateMinutes} min</span>
                </div>
              )}
              {success.deviceNewlyBound && (
                <p className="mt-2 flex items-center justify-center gap-1.5 rounded-md bg-primary/10 p-2 text-xs text-primary">
                  <Smartphone className="h-3.5 w-3.5" />
                  This phone is now registered as your attendance device.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-lg bg-muted/50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Check-In</span>
                <span className="font-mono font-medium">
                  {formatISTTime(success.checkInAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Check-Out</span>
                <span className="font-mono font-semibold">
                  {formatISTTime(success.checkOutAt)}
                </span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="text-muted-foreground">Work Duration</span>
                <span className="font-semibold">{formatDuration(success.workMinutes)}</span>
              </div>
              {success.needsReview && (
                <Alert variant="warning" className="text-left text-xs mt-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Short shift (&lt; 4 hrs) has been flagged for Admin review.
                  </span>
                </Alert>
              )}
            </div>
          )}

          <Button asChild size="lg" className="w-full">
            <Link href="/staff">Back to Home</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Point your camera at the rotating QR code on the college kiosk screen. Keep the full square code inside the frame.
      </p>

      {/* GPS Status Bar */}
      <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5 text-xs">
        <div className="flex items-start gap-2 min-w-0">
          <MapPin
            className={`h-4 w-4 shrink-0 mt-0.5 ${
              gps.status === "ready"
                ? "text-emerald-600 dark:text-emerald-400"
                : gps.status === "error"
                  ? "text-destructive"
                  : "text-amber-500 animate-pulse"
            }`}
          />
          <span className="leading-snug">
            {gps.status === "ready"
              ? `Location ready (±${Math.round(gps.accuracy ?? 0)} m)`
              : gps.status === "retrying"
                ? "Location is taking a moment — retrying GPS..."
                : gps.status === "fetching"
                  ? "Getting your GPS location..."
                  : gps.error || "Location unavailable"}
          </span>
        </div>
        <Button
          type="button"
          variant={gps.status === "error" ? "outline" : "ghost"}
          size="sm"
          className="h-7 shrink-0 px-2 text-xs"
          onClick={() => void fetchLocation().catch(() => {})}
          disabled={gps.status === "fetching" || gps.status === "retrying"}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${
              gps.status === "fetching" || gps.status === "retrying" ? "animate-spin" : ""
            }`}
          />
          {gps.status === "error" && "Retry"}
        </Button>
      </div>

      {/* Camera Preview — clean square that fits the whole QR code */}
      <Card className="overflow-hidden">
        <CardContent className="p-3">
          <div className="relative mx-auto w-full max-w-[360px] min-h-[280px] overflow-hidden rounded-xl bg-black">
            <div id={scannerContainerId} className="w-full" />

            {cameraState === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
                <Camera className="h-8 w-8 animate-pulse" />
                <p className="text-sm">Starting camera...</p>
              </div>
            )}

            {processing && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-white px-4 text-center">
                <Loader2 className="h-8 w-8 animate-spin" />
                <p className="text-sm font-medium">
                  {gps.status === "retrying"
                    ? "Retrying GPS location..."
                    : gps.status === "fetching"
                      ? "Waiting for GPS location..."
                      : "Verifying QR, device & location..."}
                </p>
              </div>
            )}
          </div>

          {cameraState === "error" && cameraError && (
            <Alert variant="destructive" className="mt-3 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{cameraError}</p>
                <Button size="sm" variant="outline" onClick={() => void startCamera()}>
                  Retry Camera
                </Button>
              </div>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Rejected Scan Error */}
      {resultError && (
        <Alert variant="destructive" className="text-sm">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <p>{resultError}</p>
            <Button size="sm" variant="outline" onClick={resumeScanning}>
              <RefreshCw className="h-3.5 w-3.5" />
              Scan Again
            </Button>
          </div>
        </Alert>
      )}

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground text-center">
        <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
        Verified with server time (IST), campus radius & your registered device.
      </p>

      {/* Check-Out Confirmation Dialog */}
      <Dialog
        open={Boolean(checkoutConfirm)}
        onOpenChange={(open) => {
          if (!open && !confirming) resumeScanning();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Check-Out</DialogTitle>
            <DialogDescription>
              Review your hours before recording check-out. You can only check out once per day.
            </DialogDescription>
          </DialogHeader>

          {checkoutConfirm && (
            <div className="space-y-3">
              <div className="space-y-2 rounded-lg border bg-muted/40 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Check-In</span>
                  <span className="font-mono font-medium">
                    {formatISTTime(checkoutConfirm.checkInAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Check-Out (Server IST)</span>
                  <span className="font-mono font-semibold">
                    {formatISTTime(checkoutConfirm.proposedCheckOutAt)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2">
                  <span className="text-muted-foreground">Total Work Time</span>
                  <span className="font-bold">
                    {formatDuration(checkoutConfirm.workMinutes)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Calculated Status</span>
                  <Badge variant={STATUS_META[checkoutConfirm.previewStatus].variant}>
                    {STATUS_META[checkoutConfirm.previewStatus].label}
                  </Badge>
                </div>
              </div>

              {checkoutConfirm.needsReview ? (
                <Alert variant="warning" className="text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Work time is below 4 hours. Checking out now will record{" "}
                    <strong>Half-Day</strong> and flag this day for{" "}
                    <strong>Admin review</strong>.
                  </span>
                </Alert>
              ) : checkoutConfirm.previewStatus === "half_day" ? (
                <Alert variant="warning" className="text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Checking out now will be recorded as <strong>Half-Day</strong>{" "}
                    based on your shift rules.
                  </span>
                </Alert>
              ) : null}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={resumeScanning}
              disabled={confirming}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmCheckout()}
              disabled={confirming}
            >
              {confirming && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Check-Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
