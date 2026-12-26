import { GraduationCap, MapPin, QrCode, ShieldCheck, Smartphone } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/components/auth/login-form";
import { TodayTimeline } from "@/components/attendance/today-timeline";
import { isSupabaseConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();

  return (
    <main className="grid min-h-screen lg:grid-cols-12 bg-background">
      {/* Left Panel: Welcoming Education-Themed Brand Story */}
      <section className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-[#1E3A78] dark:bg-[#162033] p-12 text-white">
        {/* Subtle campus architectural grid pattern */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]"
        >
          <defs>
            <pattern
              id="campus-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#campus-grid)" />
        </svg>

        {/* Soft ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#7AA7FF]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-sky-300/15 blur-3xl"
        />

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight">Smart Attendance</p>
            <p className="text-xs text-white/70">Campus Staff Attendance</p>
          </div>
        </div>

        {/* Main editorial message */}
        <div className="relative z-10 max-w-xl space-y-8">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-medium text-white/90 ring-1 ring-white/20">
              <QrCode className="h-3.5 w-3.5 text-sky-200" />
              Built for modern college campuses
            </span>
            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-5xl">
              Simple, trusted attendance for every morning.
            </h1>
            <p className="text-base leading-relaxed text-white/75">
              Staff scan a rotating gate QR from their phone in seconds. Administrators get calm daily clarity, leave approvals, and audit-ready reports in IST.
            </p>
          </div>

          {/* Signature element preview */}
          <div className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/20 backdrop-blur-sm">
            <TodayTimeline
              shiftStart="09:00:00"
              shiftEnd="17:00:00"
              graceMinutes={15}
              checkInAt="2026-12-26T03:36:00.000Z"
              checkOutAt="2026-12-26T11:40:00.000Z"
              compact
              onDarkHero
            />
          </div>
        </div>

        {/* Quiet trust pillars */}
        <div className="relative z-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-6 text-xs text-white/80">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sky-200" />
            <span>Rotating 30s QR</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 shrink-0 text-sky-200" />
            <span>One phone per staff</span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-sky-200" />
            <span>Campus geofence</span>
          </div>
        </div>
      </section>

      {/* Right Panel: Airy Sign-In Canvas */}
      <section className="relative flex lg:col-span-5 flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Smart Attendance</p>
              <p className="text-[11px] text-muted-foreground leading-tight">
                Campus Staff Attendance
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-sm space-y-7 py-10">
          <div className="space-y-2">
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Welcome back
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Sign in with your college email to continue to the Admin, Staff, or Kiosk portal.
            </p>
          </div>

          <div className="rounded-2xl border bg-card p-6 sm:p-7 shadow-[0_4px_20px_rgba(28,36,52,0.05)] dark:shadow-none">
            <LoginForm
              initialError={params.error ?? null}
              supabaseConfigured={configured}
            />
          </div>

          <p className="text-center text-xs text-muted-foreground">
            First time signing in? You&apos;ll be guided to replace your temporary password right away.
          </p>
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Server time · Asia/Kolkata (IST)</span>
          <span>Secure campus access</span>
        </div>
      </section>
    </main>
  );
}
