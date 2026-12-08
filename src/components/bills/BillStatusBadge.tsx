import type { BillListItem } from "@/types";

const STATUS_CONFIG: Record<
  BillListItem["status"],
  { label: string; className: string }
> = {
  PAID: {
    label: "PAID",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  PARTIAL: {
    label: "PARTIAL",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  UNPAID: {
    label: "UNPAID",
    className: "bg-rose-50 text-rose-700 border border-rose-200",
  },
  VOID: {
    label: "VOID",
    className:
      "bg-slate-100 text-slate-500 border border-slate-200 line-through",
  },
};

export function BillStatusBadge({
  status,
}: {
  status: BillListItem["status"];
}) {
  const config = STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.className}`}
    >
      {config.label}
    </span>
  );
}
