"use client";

import { useRouter } from "next/navigation";
import { format, parse } from "date-fns";
import { ArrowLeft, Printer } from "lucide-react";
import { formatPaymentMethodLabel } from "@/components/payments/PaymentMethodBadge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import type { PaymentReceiptData } from "@/types";

interface PrintableReceiptViewProps {
  receipt: PaymentReceiptData;
}

function formatBillingMonthLabel(month: string | null): string {
  if (!month) return "One-time";
  try {
    return format(parse(month, "yyyy-MM", new Date()), "MMM yyyy");
  } catch {
    return month;
  }
}

export function PrintableReceiptView({ receipt }: PrintableReceiptViewProps) {
  const router = useRouter();
  const { company, payment, subscriber, bill } = receipt;

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{`
        @media print {
          @page {
            size: 80mm auto;
            margin: 2mm;
          }
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="no-print mx-auto mb-4 flex max-w-md items-center justify-between px-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.back()}
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back
        </Button>

        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1.5 h-4 w-4" />
          Print Receipt
        </Button>
      </div>

      <div className="relative mx-auto w-[80mm] max-w-full border border-slate-300 bg-white p-4 font-mono text-[11px] leading-tight text-black shadow-sm print:w-[76mm] print:border-0 print:p-1 print:shadow-none">
        {payment.isVoided && (
          <div className="mb-2 border-2 border-dashed border-black p-1.5 text-center font-bold uppercase">
            *** VOIDED RECEIPT ***
            {payment.voidReason && (
              <div className="mt-0.5 text-[10px] font-normal normal-case">
                Reason: {payment.voidReason}
              </div>
            )}
          </div>
        )}

        <div className="text-center">
          <h1 className="text-sm font-bold uppercase">{company.ispName}</h1>
          {company.phone && <p className="mt-0.5">{company.phone}</p>}
          {company.address && <p className="mt-0.5">{company.address}</p>}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span className="font-bold">RECEIPT #:</span>
            <span>{payment.receiptNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>DATE/TIME:</span>
            <span className="tabular-nums">
              {format(new Date(payment.paidAt), "dd MMM yyyy HH:mm")}
            </span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span>CUSTOMER:</span>
            <span className="text-right font-bold">{subscriber.fullName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>PHONE:</span>
            <span>{subscriber.phone}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>AREA:</span>
            <span className="text-right">{subscriber.areaName}</span>
          </div>
          {subscriber.pppoeUsername && (
            <div className="flex justify-between gap-2">
              <span>PPPoE ID:</span>
              <span>{subscriber.pppoeUsername}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span>PACKAGE:</span>
            <span className="text-right">
              {subscriber.packageName} ({subscriber.packageSpeedLabel})
            </span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span>BILL #:</span>
            <span>{bill.billNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>MONTH:</span>
            <span>{formatBillingMonthLabel(bill.billingMonth)}</span>
          </div>
          <div>
            <span>DESC: </span>
            <span>{bill.description}</span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1 tabular-nums">
          <div className="flex justify-between gap-2">
            <span>BILL TOTAL:</span>
            <span>{formatCurrency(bill.totalAmount, company.currencySymbol)}</span>
          </div>
          <div className="flex justify-between gap-2 text-sm font-bold">
            <span>AMOUNT PAID:</span>
            <span>
              {formatCurrency(payment.amount, company.currencySymbol)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>REMAINING BAL:</span>
            <span>
              {formatCurrency(bill.remainingBalance, company.currencySymbol)}
            </span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span>METHOD:</span>
            <span>{formatPaymentMethodLabel(payment.paymentMethod)}</span>
          </div>
          {payment.referenceNumber && (
            <div className="flex justify-between gap-2">
              <span>REF #:</span>
              <span>{payment.referenceNumber}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span>COLLECTED BY:</span>
            <span className="font-bold">{payment.collectedByName}</span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <p className="text-center text-[10px]">
          {company.receiptFooter || "Thank you for your payment!"}
        </p>
      </div>
    </div>
  );
}
