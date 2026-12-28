"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  BarChart3,
  Building2,
  CreditCard,
  FileText,
  LayoutDashboard,
  MapPin,
  Package,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  title: string;
  adminOnly?: boolean;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "MAIN",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "Subscribers", href: "/subscribers", icon: Users },
    ],
  },
  {
    title: "BILLING",
    items: [
      { label: "Bills", href: "/bills", icon: FileText },
      { label: "Payments", href: "/payments", icon: CreditCard },
    ],
  },
  {
    title: "REPORTS",
    items: [{ label: "Reports", href: "/reports", icon: BarChart3 }],
  },
  {
    title: "ADMINISTRATION",
    adminOnly: true,
    items: [
      { label: "Areas", href: "/areas", icon: MapPin },
      { label: "Packages", href: "/packages", icon: Package },
      { label: "Staff", href: "/staff", icon: UserCog },
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Audit Logs", href: "/audit-logs", icon: ShieldCheck },
    ],
  },
];

const SUPER_ADMIN_SECTIONS: NavSection[] = [
  {
    title: "PLATFORM",
    items: [
      {
        label: "Organizations / ISPs",
        href: "/super-admin",
        icon: Building2,
      },
    ],
  },
];

interface SidebarProps {
  ispName: string;
  role: Role;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({
  ispName,
  role,
  onNavigate,
  showCloseButton,
  onClose,
}: {
  ispName: string;
  role: Role;
  onNavigate?: () => void;
  showCloseButton?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const isSuperAdmin = role === "SUPER_ADMIN";
  const visibleSections = isSuperAdmin
    ? SUPER_ADMIN_SECTIONS
    : NAV_SECTIONS.filter((section) => !section.adminOnly || role === "ADMIN");

  return (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <Link
          href={isSuperAdmin ? "/super-admin" : "/"}
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Wifi className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {ispName}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {isSuperAdmin ? "Platform Control" : "Billing & Recovery"}
            </p>
          </div>
        </Link>
        {showCloseButton && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav
        aria-label="Primary Navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        {visibleSections.map((section) => (
          <div key={section.title}>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              {section.title}
            </p>
            <ul className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-3 rounded-r-lg px-3 py-2 text-sm transition-colors",
                        isActive
                          ? "border-l-2 border-blue-500 bg-blue-600/15 font-medium text-blue-400"
                          : "border-l-2 border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800 px-5 py-3 text-xs text-slate-500">
        {isSuperAdmin ? "Platform Administration" : "ISP Billing Portal"}
      </div>
    </div>
  );
}

export function Sidebar({
  ispName,
  role,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <SidebarContent ispName={ispName} role={role} />
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col shadow-xl">
            <SidebarContent
              ispName={ispName}
              role={role}
              onNavigate={onCloseMobile}
              showCloseButton
              onClose={onCloseMobile}
            />
          </aside>
        </div>
      )}
    </>
  );
}
