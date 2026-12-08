"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PaymentMethod } from "@prisma/client";
import { CheckCircle2, CreditCard, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { recordPayment, type RecordPaymentResult } from "@/actions/payments";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PayableBillOption } from "@/types";

interface RecordPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payableBills?: PayableBillOption[];
  preselectedBill?: PayableBillOption | null;
  currencySymbol: string;
  collectorName?: string;
}

const PAYMENT_METHOD_ITEMS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "MOBILE_WALLET", label: "Mobile Wallet" },
  { value: "CHEQUE", label: "Cheque" },
];

export function RecordPaymentDialog({
  open,
  onOpenChange,
  payableBills = [],
  preselectedBill = null,
  currencySymbol,
  collectorName,
}: RecordPaymentDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [selectedBillId, setSelectedBillId] = useState(
    preselectedBill?.id ?? ""
  );
  const [amount, setAmount] = useState(
    preselectedBill ? preselectedBill.remainingBalance.toFixed(2) : ""
  );
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [receiptResult, setReceiptResult] =
    useState<RecordPaymentResult | null>(null);

  const billOptions = useMemo(() => {
    const source = preselectedBill ? [preselectedBill] : payableBills;
    return source.map((bill) => ({
      value: bill.id,
      label: `${bill.billNumber} · ${bill.subscriberName} · Due ${formatCurrency(
        bill.remainingBalance,
        currencySymbol
      )}`,
    }));
  }, [preselectedBill, payableBills, currencySymbol]);

  const billLabelMap = useMemo(
    () => new Map(billOptions.map((o) => [o.value, o.label])),
    [billOptions]
  );

  const methodLabelMap = useMemo(
    () => new Map(PAYMENT_METHOD_ITEMS.map((o) => [o.value, o.label])),
    []
  );

  const billByIdMap = useMemo(() => {
    const map = new Map<string, PayableBillOption>();
    if (preselectedBill) map.set(preselectedBill.id, preselectedBill);
    for (const bill of payableBills) map.set(bill.id, bill);
    return map;
  }, [preselectedBill, payableBills]);

  const activeBill = preselectedBill ?? billByIdMap.get(selectedBillId) ?? null;

  useEffect(() => {
    if (open) {
      setSelectedBillId(preselectedBill?.id ?? "");
      setAmount(
        preselectedBill ? preselectedBill.remainingBalance.toFixed(2) : ""
      );
      setMethod("CASH");
      setReferenceNumber("");
      setNotes("");
      setError(null);
      setReceiptResult(null);
    }
  }, [open, preselectedBill]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      const initialId = preselectedBill?.id ?? "";
      setSelectedBillId(initialId);
      setAmount(
        preselectedBill ? preselectedBill.remainingBalance.toFixed(2) : ""
      );
      setMethod("CASH");
      setReferenceNumber("");
      setNotes("");
      setError(null);
      setReceiptResult(null);
    }
    onOpenChange(nextOpen);
  };

  const handleBillChange = (billId: string | null) => {
    const nextId = billId ?? "";
    setSelectedBillId(nextId);
    const chosen = billByIdMap.get(nextId);
    if (chosen) {
      setAmount(chosen.remainingBalance.toFixed(2));
    } else {
      setAmount("");
    }
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const targetBillId = preselectedBill?.id ?? selectedBillId;
    if (!targetBillId) {
      setError("Please select an unpaid or partial bill.");
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Payment amount must be greater than 0.");
      return;
    }

    startTransition(async () => {
      const result = await recordPayment({
        billId: targetBillId,
        amount: numericAmount,
        method,
        referenceNumber,
        notes,
      });

      if (!result.success) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      setReceiptResult(result.data);
      toast.success(`Payment ${result.data.receiptNumber} recorded.`, {
        action: {
          label: "Print Receipt",
          onClick: () =>
            router.push(`/receipts/${result.data.id}/print`),
        },
      });
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {receiptResult ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                Payment Recorded
              </DialogTitle>
              <DialogDescription>
                Receipt generated and bill balance updated atomically.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Receipt Number</span>
                <span className="font-mono font-semibold text-slate-900">
                  {receiptResult.receiptNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Bill Status</span>
                <span className="font-semibold text-slate-900">
                  {receiptResult.newStatus}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Remaining Bill Balance</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(
                    receiptResult.remainingBalance,
                    currencySymbol
                  )}
                </span>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:justify-between">
              <Link
                href={`/receipts/${receiptResult.id}/print`}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "inline-flex items-center gap-2"
                )}
                onClick={() => onOpenChange(false)}
              >
                <Printer className="h-4 w-4" />
                Print Receipt
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-blue-600" />
                Record Payment
              </DialogTitle>
              <DialogDescription>
                Collect a full or partial payment against an unpaid or partial
                subscriber invoice.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              {collectorName && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-800">
                  Recording as:{" "}
                  <strong className="font-semibold">{collectorName}</strong>
                </div>
              )}

              {!preselectedBill && (
                <div className="space-y-1.5">
                  <Label htmlFor="payment-bill">Select Bill</Label>
                  <Select
                    value={selectedBillId}
                    onValueChange={handleBillChange}
                    items={billOptions}
                    disabled={isPending}
                  >
                    <SelectTrigger
                      id="payment-bill"
                      aria-label="Select Bill"
                      className="w-full"
                    >
                      <SelectValue placeholder="Choose an unpaid or partial bill">
                        {selectedBillId
                          ? billLabelMap.get(selectedBillId) ??
                            "Choose an unpaid or partial bill"
                          : "Choose an unpaid or partial bill"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {billOptions.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          No unpaid or partial bills available.
                        </div>
                      ) : (
                        billOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {activeBill && (
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {activeBill.subscriberName}
                    </span>
                    <span className="font-mono font-semibold text-slate-700">
                      {activeBill.billNumber}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    {activeBill.subscriberPhone}
                    {activeBill.subscriberPppoe
                      ? ` · ${activeBill.subscriberPppoe}`
                      : ""}
                    {" · "}
                    {activeBill.description}
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-slate-700 tabular-nums">
                    <span>
                      Total:{" "}
                      {formatCurrency(activeBill.totalAmount, currencySymbol)} ·
                      Paid:{" "}
                      {formatCurrency(activeBill.paidAmount, currencySymbol)}
                    </span>
                    <span className="font-semibold text-rose-700">
                      Due:{" "}
                      {formatCurrency(
                        activeBill.remainingBalance,
                        currencySymbol
                      )}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="payment-amount">
                    Amount ({currencySymbol})
                  </Label>
                  <Input
                    id="payment-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={activeBill ? activeBill.remainingBalance : undefined}
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    disabled={isPending}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="payment-method">Payment Method</Label>
                  <Select
                    value={method}
                    onValueChange={(value) =>
                      setMethod((value as PaymentMethod) ?? "CASH")
                    }
                    items={PAYMENT_METHOD_ITEMS}
                    disabled={isPending}
                  >
                    <SelectTrigger
                      id="payment-method"
                      aria-label="Payment Method"
                      className="w-full"
                    >
                      <SelectValue placeholder="Select method">
                        {methodLabelMap.get(method) ?? "Cash"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHOD_ITEMS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment-reference">
                  Reference / Transaction ID (Optional)
                </Label>
                <Input
                  id="payment-reference"
                  placeholder="e.g., Bank Trx ID, EasyPaisa ref, or Cheque #"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment-notes">Notes (Optional)</Label>
                <Textarea
                  id="payment-notes"
                  placeholder="Optional payment note..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  disabled={isPending}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                >
                  {error}
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || (!preselectedBill && !selectedBillId)}
                >
                  {isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirm Payment
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
