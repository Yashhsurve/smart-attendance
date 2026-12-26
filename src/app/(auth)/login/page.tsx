import { QrCode } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/components/auth/login-form";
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
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-accent/40 p-4">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
            <QrCode className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Smart Attendance</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            QR-based staff attendance for colleges
          </p>
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Sign in to your account</CardTitle>
            <CardDescription>
              Use your college email and password to continue as Admin, Staff, or Kiosk.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm initialError={params.error ?? null} supabaseConfigured={configured} />
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          First time logging in? You will be asked to replace your temporary password.
        </p>
      </div>
    </main>
  );
}
