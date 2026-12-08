"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { voidBill } from "@/actions/bills";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import type { BillListItem } from "@/types";

interface VoidBillDialogProps {
  bill: BillListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currencySymbol: string;
}

export function VoidBillDialog({
  bill,
  open,
  onOpenChange,
  currencySymbol,
}: VoidBillDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setReason("");
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  if (!bill) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await voidBill({
        billId: bill.id,
        reason,
      });

      if (!result.success) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(`Bill ${bill.billNumber} has been voided.`);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="h-5 w-5" />
            Void Bill {bill.billNumber}
          </DialogTitle>
          <DialogDescription>
            Voiding permanently cancels this bill and removes it from revenue
            and arrears calculations.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <p className="font-medium text-slate-900">{bill.subscriberName}</p>
            <p className="text-xs text-slate-600">{bill.description}</p>
            <p className="mt-1 text-xs font-semibold text-slate-700 tabular-nums">
              Total: {formatCurrency(bill.totalAmount, currencySymbol)} · Paid:{" "}
              {formatCurrency(bill.paidAmount, currencySymbol)}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="void-reason">Reason for Voiding</Label>
            <Textarea
              id="void-reason"
              placeholder="Explain why this invoice is being voided (minimum 5 characters)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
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
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm Void
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
