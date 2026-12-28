"use client";

import { useTransition } from "react";
import { usePathname } from "next/navigation";
import type { Role } from "@prisma/client";
import { Loader2, LogOut, Menu } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { clearSessionTimeoutStorage } from "@/components/auth/SessionTimeoutGuard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ROUTE_TITLES: Array<{ prefix: string; title: string; group: string }> = [
  {
    prefix: "/super-admin/organizations",
    title: "ISP Organization Details",
    group: "Platform",
  },
  { prefix: "/super-admin", title: "Organizations & ISPs", group: "Platform" },
  { prefix: "/subscribers", title: "Subscriber Directory", group: "Main" },
  { prefix: "/bills", title: "Bills & Bulk Generation", group: "Billing" },
  { prefix: "/payments", title: "Payment History", group: "Billing" },
  { prefix: "/reports", title: "Overdue & Cash Reports", group: "Reports" },
  { prefix: "/areas", title: "Areas & Zones", group: "Administration" },
  { prefix: "/packages", title: "Internet Packages", group: "Administration" },
  { prefix: "/staff", title: "Staff & Collectors", group: "Administration" },
  { prefix: "/settings", title: "Company Settings", group: "Administration" },
  { prefix: "/audit-logs", title: "System Audit Logs", group: "Administration" },
];

function getPageHeader(pathname: string): { title: string; group: string } {
  if (pathname === "/") {
    return { title: "Overview Dashboard", group: "Main" };
  }
  const match = ROUTE_TITLES.find(
    (entry) =>
      pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  );
  if (match) {
    return { title: match.title, group: match.group };
  }
  return { title: "Overview Dashboard", group: "Main" };
}

interface TopbarProps {
  userName: string;
  userRole: Role;
  onOpenMobile: () => void;
}

export function Topbar({ userName, userRole, onOpenMobile }: TopbarProps) {
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const header = getPageHeader(pathname);

  const handleLogout = () => {
    startTransition(async () => {
      clearSessionTimeoutStorage();
      await logoutAction();
    });
  };

  const roleBadgeClass =
    userRole === "SUPER_ADMIN"
      ? "bg-purple-50 text-purple-700 border border-purple-200"
      : userRole === "ADMIN"
        ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
        : "bg-sky-50 text-sky-700 border border-sky-200";

  const roleLabel =
    userRole === "SUPER_ADMIN" ? "SUPER ADMIN" : userRole;

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="min-w-0">
          <p className="hidden text-xs font-medium text-slate-400 sm:block">
            {header.group}
          </p>
          <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
            {header.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
            {userName.trim().charAt(0).toUpperCase() || "U"}
          </span>
          <span className="hidden max-w-36 truncate text-sm font-medium text-slate-800 sm:inline">
            {userName}
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium",
              roleBadgeClass
            )}
          >
            {roleLabel}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleLogout}
          disabled={isPending}
          className="border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Logout</span>
        </Button>
      </div>
    </header>
  );
}
