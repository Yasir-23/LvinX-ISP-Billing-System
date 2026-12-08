"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Info, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { generateBulkMonthlyBills } from "@/actions/bills";
import { Button } from "@/components/ui/button";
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

interface BulkGenerateBillsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBillingMonth?: string;
}

function getDefaultDueDate(month: string): string {
  return /^\d{4}-\d{2}$/.test(month)
    ? `${month}-10`
    : format(new Date(), "yyyy-MM-10");
}

export function BulkGenerateBillsDialog({
  open,
  onOpenChange,
  defaultBillingMonth,
}: BulkGenerateBillsDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const initialMonth = defaultBillingMonth || format(new Date(), "yyyy-MM");

  const [billingMonth, setBillingMonth] = useState(initialMonth);
  const [dueDate, setDueDate] = useState(getDefaultDueDate(initialMonth));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      const month = defaultBillingMonth || format(new Date(), "yyyy-MM");
      setBillingMonth(month);
      setDueDate(getDefaultDueDate(month));
      setDueDateTouched(false);
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleMonthChange = (nextMonth: string) => {
    setBillingMonth(nextMonth);
    if (!dueDateTouched && /^\d{4}-\d{2}$/.test(nextMonth)) {
      setDueDate(`${nextMonth}-10`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await generateBulkMonthlyBills({
        billingMonth,
        dueDate,
      });

      if (!result.success) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      const { createdCount, skippedCount, billingMonth: billedMonth } =
        result.data;
      toast.success(
        `Monthly billing for ${billedMonth}: ${createdCount} created, ${skippedCount} skipped.`
      );
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-600" />
            Generate Monthly Bills
          </DialogTitle>
          <DialogDescription>
            Create monthly invoices for all active subscribers for a billing
            cycle.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>
              This action is idempotent. Only <strong>ACTIVE</strong>{" "}
              subscribers are billed using their custom rate or package price,
              and subscribers already billed for the selected month are
              automatically skipped.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bulk-billing-month">Billing Month</Label>
            <Input
              id="bulk-billing-month"
              type="month"
              value={billingMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bulk-due-date">Due Date</Label>
            <Input
              id="bulk-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDateTouched(true);
                setDueDate(e.target.value);
              }}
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
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Generate Bills
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
