import type { PaymentMethod } from "@prisma/client";

const METHOD_CONFIG: Record<
  PaymentMethod,
  { label: string; className: string }
> = {
  CASH: {
    label: "Cash",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  BANK_TRANSFER: {
    label: "Bank Transfer",
    className: "bg-blue-50 text-blue-700 border border-blue-200",
  },
  MOBILE_WALLET: {
    label: "Mobile Wallet",
    className: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  },
  CHEQUE: {
    label: "Cheque",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  },
};

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  return METHOD_CONFIG[method]?.label ?? method;
}

export function PaymentMethodBadge({ method }: { method: PaymentMethod }) {
  const config = METHOD_CONFIG[method];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${config.className}`}
    >
      {config.label}
    </span>
  );
}
