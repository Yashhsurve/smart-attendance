export const APP_TIMEZONE = "Asia/Kolkata";

export function formatISTDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatISTTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatISTDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Returns YYYY-MM-DD in Asia/Kolkata */
export function todayISTDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/** Formats Postgres HH:mm(:ss) string as 09:00 AM */
export function formatTime12h(timeValue: string | null | undefined): string {
  if (!timeValue) return "—";
  const [hStr, mStr] = timeValue.split(":");
  const hour = Number(hStr);
  const minute = Number(mStr ?? "0");
  if (Number.isNaN(hour) || Number.isNaN(minute)) return timeValue;
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(displayHour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

/** Formats minutes as "7h 30m" */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—";
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export const WEEKDAY_OPTIONS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 7, short: "Sun", label: "Sunday" },
] as const;

export function formatWorkingDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return "Every day";
  if (sorted.join(",") === "1,2,3,4,5,6") return "Mon – Sat";
  if (sorted.join(",") === "1,2,3,4,5") return "Mon – Fri";
  return sorted
    .map((d) => WEEKDAY_OPTIONS.find((w) => w.value === d)?.short ?? String(d))
    .join(", ");
}

/** Adds minutes to an HH:mm(:ss) time string for live rule previews */
export function addMinutesToTime(timeValue: string, minutesToAdd: number): string {
  const [hStr, mStr] = timeValue.split(":");
  const base = Number(hStr) * 60 + Number(mStr ?? "0");
  if (Number.isNaN(base)) return "—";
  const total = ((base + minutesToAdd) % 1440 + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return formatTime12h(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
}

/** Converts an IST calendar date (YYYY-MM-DD) + HH:MM time into UTC ISO string */
export function istDateTimeToISO(dateStr: string, timeHHMM: string): string {
  const cleanTime = timeHHMM.length === 5 ? `${timeHHMM}:00` : timeHHMM;
  const dt = new Date(`${dateStr}T${cleanTime}+05:30`);
  return dt.toISOString();
}

/** Extracts HH:MM in Asia/Kolkata from a UTC ISO timestamp (for <input type="time">) */
export function isoToISTTimeInput(value: string | null | undefined): string {
  if (!value) return "";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h === "24" ? "00" : h}:${m}`;
}

/** Counts inclusive calendar days between two YYYY-MM-DD strings */
export function countDaysInclusive(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((end - start) / 86400000) + 1);
}
