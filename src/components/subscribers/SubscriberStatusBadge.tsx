"use client";

import type { SubscriberStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<SubscriberStatus, string> = {
  ACTIVE: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  SUSPENDED: "border border-amber-200 bg-amber-50 text-amber-700",
  DISCONNECTED: "border border-slate-200 bg-slate-100 text-slate-600",
};

export function SubscriberStatusBadge({ status }: { status: SubscriberStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        STATUS_STYLES[status]
      )}
    >
      {status}
    </span>
  );
}
