"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Loader2, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { createAdHocBill } from "@/actions/bills";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import type { SelectOptionItem } from "@/types";

interface CreateAdHocBillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscribers: SelectOptionItem[];
  currencySymbol: string;
}

export function CreateAdHocBillDialog({
  open,
  onOpenChange,
  subscribers,
  currencySymbol,
}: CreateAdHocBillDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [subscriberId, setSubscriberId] = useState("");
  const [billingMonth, setBillingMonth] = useState(
    format(new Date(), "yyyy-MM")
  );
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState("0");
  const [dueDate, setDueDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [error, setError] = useState<string | null>(null);

  const subscriberOptions = useMemo(
    () =>
      subscribers.map((s) => ({
        value: s.id,
        label: `${s.name}${s.subtitle ? ` (${s.subtitle})` : ""}${
          s.isActive === false ? " (Inactive)" : ""
        }`,
      })),
    [subscribers]
  );

  const subscriberLabelMap = useMemo(
    () => new Map(subscriberOptions.map((o) => [o.value, o.label])),
    [subscriberOptions]
  );

  const parsedAmount = Number(amount) || 0;
  const parsedDiscount = Number(discount) || 0;
  const netTotal = Math.max(0, parsedAmount - parsedDiscount);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setSubscriberId("");
      setBillingMonth(format(new Date(), "yyyy-MM"));
      setDescription("");
      setAmount("");
      setDiscount("0");
      setDueDate(format(new Date(), "yyyy-MM-dd"));
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const numAmount = Number(amount);
    const numDiscount = discount.trim() === "" ? 0 : Number(discount);

    if (!subscriberId) {
      setError("Please select a subscriber.");
      return;
    }

    startTransition(async () => {
      const result = await createAdHocBill({
        subscriberId,
        billingMonth: billingMonth.trim() || undefined,
        description,
        amount: numAmount,
        discount: numDiscount,
        dueDate,
      });

      if (!result.success) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(`Ad-hoc bill ${result.data.billNumber} created.`);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-blue-600" />
            Create Ad-hoc Bill
          </DialogTitle>
          <DialogDescription>
            Issue a custom one-time charge (e.g., installation fee, router
            replacement, or cable repair).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="adhoc-subscriber">Subscriber</Label>
            <Select
              value={subscriberId}
              onValueChange={(value) => setSubscriberId(value ?? "")}
              items={subscriberOptions}
              disabled={isPending}
            >
              <SelectTrigger
                id="adhoc-subscriber"
                aria-label="Subscriber"
                className="w-full"
              >
                <SelectValue placeholder="Select a subscriber">
                  {subscriberId
                    ? subscriberLabelMap.get(subscriberId) ??
                      "Select a subscriber"
                    : "Select a subscriber"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {subscriberOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adhoc-description">Description</Label>
            <Input
              id="adhoc-description"
              placeholder="e.g., Fiber router replacement or installation fee"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              disabled={isPending}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adhoc-amount">Amount ({currencySymbol})</Label>
              <Input
                id="adhoc-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adhoc-discount">Discount ({currencySymbol})</Label>
              <Input
                id="adhoc-discount"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                disabled={isPending}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adhoc-billing-month">
                Billing Month (Optional)
              </Label>
              <Input
                id="adhoc-billing-month"
                type="month"
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adhoc-due-date">Due Date</Label>
              <Input
                id="adhoc-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                disabled={isPending}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
            <span className="font-medium text-slate-600">Net Bill Total</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {formatCurrency(netTotal, currencySymbol)}
            </span>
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
              Create Bill
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
