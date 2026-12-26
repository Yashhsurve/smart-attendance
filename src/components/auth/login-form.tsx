"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

interface LoginFormProps {
  initialError?: string | null;
  supabaseConfigured: boolean;
}

const ERROR_MESSAGES: Record<string, string> = {
  inactive:
    "Your account has been deactivated. Please contact your college administrator.",
  no_profile:
    "No app profile was found for this login. Ask your admin to finish setting up your account.",
  db_error:
    "Could not load your profile due to a database permission or query error. Check the server terminal log for the exact Postgres error code.",
  setup:
    "Supabase keys are not configured yet. Copy .env.example to .env.local and add your keys.",
};

export function LoginForm({ initialError, supabaseConfigured }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    initialError ? ERROR_MESSAGES[initialError] ?? null : null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured) {
      setError(ERROR_MESSAGES.setup);
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError || !data.user) {
        setError(signInError?.message || "Invalid email or password.");
        setLoading(false);
        return;
      }

      // Verify profile via server route so real DB errors are logged in the server terminal
      const statusRes = await fetch("/api/auth/profile-status", {
        cache: "no-store",
      });
      const statusData = await statusRes.json().catch(() => null);

      if (!statusRes.ok || !statusData?.profile) {
        await supabase.auth.signOut();
        setError(
          statusData?.error ||
            "Could not load your profile. Check the server terminal log for details."
        );
        setLoading(false);
        return;
      }

      const profile = statusData.profile as {
        role: string;
        is_active: boolean;
        must_change_password: boolean;
      };

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setError(ERROR_MESSAGES.inactive);
        setLoading(false);
        return;
      }

      if (profile.must_change_password) {
        router.replace("/change-password");
        router.refresh();
        return;
      }

      const destination =
        profile.role === "admin"
          ? "/admin/dashboard"
          : profile.role === "kiosk"
            ? "/kiosk"
            : "/staff";

      router.replace(destination);
      router.refresh();
    } catch {
      setError("Something went wrong while signing in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="email">Email Address</Label>
        <Input
          id="email"
          type="email"
          placeholder="you@college.edu"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Sign In
          </>
        )}
      </Button>
    </form>
  );
}
