import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Monitor, QrCode } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "@/components/layout/sign-out-button";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const profile = await requirePageRole(["kiosk"]);
  const supabase = await createClient();

  const [{ data: kiosk }, { data: settings }] = await Promise.all([
    supabase
      .from("kiosks")
      .select("kiosk_code, name, location_type")
      .eq("id", profile.id)
      .maybeSingle(),
    supabase
      .from("campus_settings")
      .select("college_name, qr_rotation_seconds")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-accent/30 p-6">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <ThemeToggle />
        <SignOutButton label="Sign out" variant="outline" size="sm" />
      </div>

      <Card className="w-full max-w-lg text-center shadow-sm">
        <CardHeader className="items-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
            <Monitor className="h-7 w-7" />
          </div>
          <div>
            <CardTitle className="text-xl">
              {kiosk?.name ?? profile.full_name}
            </CardTitle>
            <CardDescription className="mt-1">
              {settings?.college_name ?? "Smart College Campus"} ·{" "}
              <span className="font-mono">{kiosk?.kiosk_code ?? "KIOSK"}</span>
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="mx-auto flex h-48 w-48 flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-muted/40 p-4">
            <QrCode className="h-16 w-16 text-muted-foreground/60" />
            <p className="mt-2 text-xs text-muted-foreground">
              Rotating QR ({settings?.qr_rotation_seconds ?? 30}s) arrives in Phase 2
            </p>
          </div>
          <Badge variant="success">Kiosk Login & Role Verified</Badge>
          <p className="text-xs text-muted-foreground">
            This account can only access the kiosk display screen.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
