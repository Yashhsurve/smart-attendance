import { formatTime12h, formatISTTime, APP_TIMEZONE } from "@/lib/time";
import { cn } from "@/lib/utils";

interface TodayTimelineProps {
  /** Postgres time string e.g. "09:00:00" */
  shiftStart: string;
  /** Postgres time string e.g. "17:00:00" */
  shiftEnd: string;
  /** Grace window in minutes after shiftStart */
  graceMinutes: number;
  /** Optional check-in ISO timestamp */
  checkInAt?: string | null;
  /** Optional check-out ISO timestamp */
  checkOutAt?: string | null;
  /** Optional current ISO timestamp (shows live "Now" marker) */
  nowIso?: string | null;
  /** Compact variant for Dashboard / Login preview */
  compact?: boolean;
  /** Visual variant for dark hero surfaces (e.g. Login left panel) */
  onDarkHero?: boolean;
  className?: string;
}

function parseTimeToMinutes(timeValue: string): number {
  const [hStr, mStr] = timeValue.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? "0");
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return h * 60 + m;
}

function isoToISTMinutes(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return (h === 24 ? 0 : h) * 60 + m;
}

function minutesToTime12h(totalMin: number): string {
  const clamped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = Math.round(clamped % 60);
  return formatTime12h(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
}

/**
 * Signature visual component: a calm horizontal "Today" timeline showing
 * shift start, grace period, check-in, worked duration, check-out, and shift end.
 */
export function TodayTimeline({
  shiftStart,
  shiftEnd,
  graceMinutes,
  checkInAt = null,
  checkOutAt = null,
  nowIso = null,
  compact = false,
  onDarkHero = false,
  className,
}: TodayTimelineProps) {
  const startMin = parseTimeToMinutes(shiftStart);
  const endMinRaw = parseTimeToMinutes(shiftEnd);
  const endMin = endMinRaw > startMin ? endMinRaw : startMin + 480;
  const graceEndMin = Math.min(endMin, startMin + Math.max(0, graceMinutes));

  const checkInMin = isoToISTMinutes(checkInAt);
  const checkOutMin = isoToISTMinutes(checkOutAt);
  const nowMin = isoToISTMinutes(nowIso);

  // Give gentle padding around the shift window (and expand if a punch is outside)
  const minDomain = Math.min(
    startMin - 30,
    checkInMin !== null ? checkInMin - 15 : startMin - 30
  );
  const maxDomain = Math.max(
    endMin + 30,
    checkOutMin !== null ? checkOutMin + 15 : endMin + 30
  );
  const span = Math.max(60, maxDomain - minDomain);

  const pct = (m: number) =>
    Math.min(100, Math.max(0, ((m - minDomain) / span) * 100));

  const shiftLeft = pct(startMin);
  const shiftWidth = Math.max(2, pct(endMin) - shiftLeft);
  const graceWidth = Math.max(0, pct(graceEndMin) - shiftLeft);

  const isLateCheckIn = checkInMin !== null && checkInMin > graceEndMin;
  const workEndMin =
    checkOutMin ?? (checkInMin !== null && nowMin !== null ? Math.min(maxDomain, Math.max(checkInMin, nowMin)) : null);
  const workLeft = checkInMin !== null ? pct(checkInMin) : 0;
  const workWidth =
    checkInMin !== null && workEndMin !== null
      ? Math.max(1.2, pct(workEndMin) - workLeft)
      : 0;

  return (
    <div className={cn("space-y-2.5", className)}>
      {/* Top label row */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={cn(
            "font-semibold tracking-tight",
            onDarkHero ? "text-white/90" : "text-foreground"
          )}
        >
          Today&apos;s timeline
        </span>
        <span
          className={cn(
            "tabular-nums",
            onDarkHero ? "text-white/70" : "text-muted-foreground"
          )}
        >
          Grace until {minutesToTime12h(graceEndMin)}
        </span>
      </div>

      {/* Horizontal bar */}
      <div className={cn("relative pt-3 pb-1", compact ? "pb-0" : "pb-1")}>
        <div
          className={cn(
            "relative h-3 w-full overflow-hidden rounded-full",
            onDarkHero ? "bg-white/15" : "bg-muted"
          )}
        >
          {/* Shift window track */}
          <div
            className={cn(
              "absolute inset-y-0 rounded-full",
              onDarkHero ? "bg-white/20" : "bg-primary/15 dark:bg-primary/20"
            )}
            style={{ left: `${shiftLeft}%`, width: `${shiftWidth}%` }}
          />

          {/* Grace period tint */}
          {graceWidth > 0 && (
            <div
              className={cn(
                "absolute inset-y-0",
                onDarkHero ? "bg-sky-300/45" : "bg-primary/35 dark:bg-primary/40"
              )}
              style={{ left: `${shiftLeft}%`, width: `${graceWidth}%` }}
              title={`Grace period: ${graceMinutes} min`}
            />
          )}

          {/* Worked segment */}
          {checkInMin !== null && workWidth > 0 && (
            <div
              className={cn(
                "absolute inset-y-0 rounded-full transition-all",
                isLateCheckIn ? "bg-amber-500 dark:bg-amber-400" : "bg-emerald-500 dark:bg-emerald-400"
              )}
              style={{ left: `${workLeft}%`, width: `${workWidth}%` }}
            />
          )}
        </div>

        {/* Shift start tick */}
        <div
          className={cn(
            "absolute top-2 h-5 w-px",
            onDarkHero ? "bg-white/60" : "bg-border"
          )}
          style={{ left: `${shiftLeft}%` }}
        />

        {/* Shift end tick */}
        <div
          className={cn(
            "absolute top-2 h-5 w-px",
            onDarkHero ? "bg-white/60" : "bg-border"
          )}
          style={{ left: `${shiftLeft + shiftWidth}%` }}
        />

        {/* Live "Now" marker */}
        {nowMin !== null && !checkOutAt && (
          <div
            className="absolute top-1.5 -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${pct(nowMin)}%` }}
            title={`Now: ${minutesToTime12h(nowMin)} IST`}
          >
            <span
              className={cn(
                "h-6 w-0.5 rounded-full",
                onDarkHero ? "bg-sky-200" : "bg-primary"
              )}
            />
          </div>
        )}

        {/* Check-in pin */}
        {checkInMin !== null && (
          <div
            className="absolute top-[11px] -translate-x-1/2"
            style={{ left: `${pct(checkInMin)}%` }}
            title={`Check-in: ${formatISTTime(checkInAt)}`}
          >
            <span
              className={cn(
                "block h-3.5 w-3.5 rounded-full border-2 shadow-sm",
                onDarkHero ? "border-[#1D2D50]" : "border-card",
                isLateCheckIn
                  ? "bg-amber-500 dark:bg-amber-400"
                  : "bg-emerald-500 dark:bg-emerald-400"
              )}
            />
          </div>
        )}

        {/* Check-out pin */}
        {checkOutMin !== null && (
          <div
            className="absolute top-[11px] -translate-x-1/2"
            style={{ left: `${pct(checkOutMin)}%` }}
            title={`Check-out: ${formatISTTime(checkOutAt)}`}
          >
            <span
              className={cn(
                "block h-3.5 w-3.5 rounded-full border-2 shadow-sm bg-primary",
                onDarkHero ? "border-[#1D2D50]" : "border-card"
              )}
            />
          </div>
        )}
      </div>

      {/* Bottom readable axis & pin legend */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums",
          onDarkHero ? "text-white/75" : "text-muted-foreground"
        )}
      >
        <span>Start {formatTime12h(shiftStart)}</span>
        <span className="flex items-center gap-3">
          {checkInAt && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  isLateCheckIn ? "bg-amber-500" : "bg-emerald-500"
                )}
              />
              In {formatISTTime(checkInAt)}
            </span>
          )}
          {checkOutAt && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2 w-2 rounded-full bg-primary" />
              Out {formatISTTime(checkOutAt)}
            </span>
          )}
        </span>
        <span>End {formatTime12h(shiftEnd)}</span>
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-sm bg-primary/35" />
            Grace ({graceMinutes}m)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-sm bg-emerald-500/80" />
            On-time
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-sm bg-amber-500/80" />
            Late check-in
          </span>
        </div>
      )}
    </div>
  );
}
