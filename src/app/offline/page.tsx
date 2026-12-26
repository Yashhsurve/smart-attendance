import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <WifiOff className="h-7 w-7" />
          </div>
          <div>
            <CardTitle className="text-lg">You&apos;re Offline</CardTitle>
            <CardDescription className="mt-1">
              An active internet connection is required to verify rotating QR codes and record attendance securely.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/staff">Try Again</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
