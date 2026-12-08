"use client";

import { format, parse } from "date-fns";
import { Ban } from "lucide-react";
import { BillStatusBadge } from "@/components/bills/BillStatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/format";
import type { BillListItem } from "@/types";

interface BillDetailsDialogProps {
  bill: BillListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currencySymbol: string;
}

function formatBillingMonthLabel(month: string | null): string {
  if (!month) return "One-time";
  try {
    return format(parse(month, "yyyy-MM", new Date()), "MMM yyyy");
  } catch {
    return month;
  }
}

export function BillDetailsDialog({
  bill,
  open,
  onOpenChange,
  currencySymbol,
}: BillDetailsDialogProps) {
  if (!bill) return null;

  const totalPayableWithArrears =
    bill.status === "VOID" ? 0 : bill.totalAmount + bill.previousBalance;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="font-mono text-base font-semibold">
              {bill.billNumber}
            </DialogTitle>
            <BillStatusBadge status={bill.status} />
          </div>
          <DialogDescription>{bill.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-xs font-medium text-slate-500">Subscriber</p>
              <p className="font-semibold text-slate-900">
                {bill.subscriberName}
              </p>
              <p className="text-xs text-slate-600">{bill.subscriberPhone}</p>
              {bill.subscriberPppoe && (
                <p className="font-mono text-xs text-slate-500">
                  {bill.subscriberPppoe}
                </p>
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Area & Cycle</p>
              <p className="font-medium text-slate-900">{bill.areaName}</p>
              <p className="text-xs text-slate-600">
                {bill.billType === "MONTHLY" ? "Monthly Bill" : "Ad-hoc Bill"} ·{" "}
                {formatBillingMonthLabel(bill.billingMonth)}
              </p>
              <p className="text-xs text-slate-600">
                Due: {format(new Date(bill.dueDate), "dd MMM yyyy")}
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between text-slate-600">
              <span>Base Amount</span>
              <span className="tabular-nums">
                {formatCurrency(bill.baseAmount, currencySymbol)}
              </span>
            </div>

            {bill.extraCharges > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Extra Charges</span>
                <span className="tabular-nums">
                  {formatCurrency(bill.extraCharges, currencySymbol)}
                </span>
              </div>
            )}

            {bill.discount > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>Discount</span>
                <span className="tabular-nums">
                  -{formatCurrency(bill.discount, currencySymbol)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-medium text-slate-900">
              <span>Current Bill Total</span>
              <span className="tabular-nums">
                {formatCurrency(bill.totalAmount, currencySymbol)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-600">
              <span>Previous Arrears Carry-Forward</span>
              <span className="tabular-nums">
                {formatCurrency(bill.previousBalance, currencySymbol)}
              </span>
            </div>

            {bill.status !== "VOID" && (
              <div className="flex items-center justify-between font-medium text-slate-800">
                <span>Total Payable (Incl. Arrears)</span>
                <span className="tabular-nums">
                  {formatCurrency(totalPayableWithArrears, currencySymbol)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-emerald-700">
              <span>Paid Against This Bill</span>
              <span className="tabular-nums">
                {formatCurrency(bill.paidAmount, currencySymbol)}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
              <span>Remaining Balance</span>
              <span className="tabular-nums">
                {formatCurrency(bill.remainingBalance, currencySymbol)}
              </span>
            </div>
          </div>

          {bill.status === "VOID" && bill.voidReason && (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-100 p-3 text-xs text-slate-700">
              <Ban className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <p className="font-semibold text-slate-800">Bill Voided</p>
                <p className="mt-0.5">{bill.voidReason}</p>
                {bill.voidedAt && (
                  <p className="mt-1 text-slate-500">
                    Voided on{" "}
                    {format(new Date(bill.voidedAt), "dd MMM yyyy, HH:mm")}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Created by {bill.createdByName}</span>
            <span>{format(new Date(bill.createdAt), "dd MMM yyyy, HH:mm")}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
