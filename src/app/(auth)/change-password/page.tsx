import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { getRoleHomePath, getSessionProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const session = await getSessionProfile();

  if (!session) {
    redirect("/login");
  }
  if (!session.profile.is_active) {
    redirect("/login?error=inactive");
  }
  if (!session.profile.must_change_password) {
    redirect(getRoleHomePath(session.profile.role));
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-accent/40 p-4">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <ThemeToggle />
        <SignOutButton label="Sign out" variant="outline" size="sm" />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Change Temporary Password</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Hi {session.profile.full_name} — please set your own password before accessing the app.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Set a new password</CardTitle>
            <CardDescription>
              You cannot access attendance pages until your temporary password is changed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
