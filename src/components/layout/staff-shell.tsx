"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, FilePlus2, Home, QrCode, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOutButton } from "@/components/layout/sign-out-button";

const STAFF_TABS = [
  { label: "Home", href: "/staff", icon: Home },
  { label: "Scan", href: "/staff/scan", icon: QrCode },
  { label: "History", href: "/staff/history", icon: CalendarDays },
  { label: "Requests", href: "/staff/requests", icon: FilePlus2 },
  { label: "Profile", href: "/staff/profile", icon: User },
];

const PAGE_TITLES: Record<string, string> = {
  "/staff": "Home",
  "/staff/scan": "Scan QR",
  "/staff/history": "History",
  "/staff/profile": "Profile",
  "/staff/requests": "Requests",
};

function getPageTitle(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  const match = Object.keys(PAGE_TITLES).find(
    (key) => key !== "/staff" && pathname.startsWith(key)
  );
  return match ? PAGE_TITLES[match] : "Home";
}

export function StaffShell({
  collegeName,
  children,
}: {
  collegeName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const pageTitle = getPageTitle(pathname);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-sm">
        <Link href="/staff" className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <QrCode className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">{pageTitle}</p>
            <p className="truncate text-[11px] text-muted-foreground leading-tight">
              {collegeName}
            </p>
          </div>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <ThemeToggle />
          <SignOutButton label="" variant="ghost" size="icon" title="Sign out" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 p-4 pb-24">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-md grid-cols-5 px-1 py-1.5">
          {STAFF_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === "/staff"
                ? pathname === "/staff"
                : pathname.startsWith(tab.href);

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors",
                  active
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
