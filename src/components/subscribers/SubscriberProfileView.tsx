"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BillStatus, PaymentMethod, SubscriberStatus } from "@prisma/client";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  FileText,
  MapPin,
  Network,
  Pencil,
  Phone,
  Receipt,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { updateSubscriberStatus } from "@/actions/subscribers";
import { SubscriberFormDialog } from "@/components/subscribers/SubscriberFormDialog";
import { SubscriberStatusBadge } from "@/components/subscribers/SubscriberStatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SelectOptionItem, SubscriberProfileData } from "@/types";

interface SubscriberProfileViewProps {
  profile: SubscriberProfileData;
  areas: SelectOptionItem[];
  packages: SelectOptionItem[];
}

const BILL_STATUS_CLASSES: Record<BillStatus, string> = {
  PAID: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  PARTIAL: "border border-amber-200 bg-amber-50 text-amber-700",
  UNPAID: "border border-rose-200 bg-rose-50 text-rose-700",
  VOID: "border border-slate-200 bg-slate-100 text-slate-500 line-through",
};

function formatPaymentMethod(method: PaymentMethod): string {
  switch (method) {
    case "CASH":
      return "Cash";
    case "BANK_TRANSFER":
      return "Bank Transfer";
    case "MOBILE_WALLET":
      return "Mobile Wallet";
    case "CHEQUE":
      return "Cheque";
  }
}

export function SubscriberProfileView({
  profile,
  areas,
  packages,
}: SubscriberProfileViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);

  const { subscriber, currencySymbol, financialSummary, bills, payments } =
    profile;

  const handleCopy = async (label: string, value: string | null) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error(`Could not copy ${label}.`);
    }
  };

  const handleStatusChange = (newStatus: SubscriberStatus) => {
    if (subscriber.status === newStatus) return;

    startTransition(async () => {
      const result = await updateSubscriberStatus(subscriber.id, newStatus);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(`Subscriber status updated to ${result.data.status}.`);
      router.refresh();
    });
  };

  const networkChips = [
    { label: "PPPoE Username", value: subscriber.pppoeUsername },
    { label: "MAC Address", value: subscriber.macAddress },
    { label: "ONU Serial", value: subscriber.onuSerial },
    { label: "Static IP", value: subscriber.staticIp },
  ];

  return (
    <div className="space-y-6">
      {/* Back Navigation & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/subscribers"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "w-fit border-slate-200 bg-white text-slate-700"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Subscribers
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  className="border-slate-200 bg-white text-slate-700"
                />
              }
            >
              Change Status
              <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={subscriber.status === "ACTIVE"}
                onClick={() => handleStatusChange("ACTIVE")}
              >
                Set ACTIVE{subscriber.status === "ACTIVE" ? " (Current)" : ""}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={subscriber.status === "SUSPENDED"}
                onClick={() => handleStatusChange("SUSPENDED")}
              >
                Set SUSPENDED
                {subscriber.status === "SUSPENDED" ? " (Current)" : ""}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={subscriber.status === "DISCONNECTED"}
                onClick={() => handleStatusChange("DISCONNECTED")}
              >
                Set DISCONNECTED
                {subscriber.status === "DISCONNECTED" ? " (Current)" : ""}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            size="sm"
            onClick={() => setEditOpen(true)}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Profile
          </Button>
        </div>
      </div>

      {/* Subscriber Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {subscriber.fullName}
              </h2>
              <SubscriberStatusBadge status={subscriber.status} />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                {subscriber.phone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {subscriber.areaName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {subscriber.packageName} ({subscriber.packageSpeedLabel})
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Connected{" "}
                {format(new Date(subscriber.connectionDate), "dd MMM yyyy")}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left md:text-right">
            <p className="text-xs font-medium text-slate-500">Monthly Rate</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatCurrency(subscriber.effectiveMonthlyPrice, currencySymbol)}
            </p>
            {subscriber.customPrice !== null && (
              <p className="text-[11px] font-medium text-amber-700">
                Custom override (Plan:{" "}
                {formatCurrency(
                  subscriber.packageMonthlyPrice,
                  currencySymbol
                )}
                )
              </p>
            )}
          </div>
        </div>

        {(subscriber.address || subscriber.cnicOrNationalId || subscriber.notes) && (
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase">
                Address
              </p>
              <p className="mt-1 text-slate-700">
                {subscriber.address || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase">
                CNIC / National ID
              </p>
              <p className="mt-1 font-mono text-xs text-slate-700">
                {subscriber.cnicOrNationalId || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase">
                Notes
              </p>
              <p className="mt-1 text-slate-700">{subscriber.notes || "—"}</p>
            </div>
          </div>
        )}

        {/* Network Details Strip */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
            <Network className="h-3.5 w-3.5" />
            Network Reference Details
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {networkChips.map((chip) => (
              <div
                key={chip.label}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">
                    {chip.label}
                  </p>
                  <p className="truncate font-mono text-xs font-medium text-slate-900">
                    {chip.value || "Not set"}
                  </p>
                </div>
                {chip.value && (
                  <button
                    type="button"
                    onClick={() => handleCopy(chip.label, chip.value)}
                    aria-label={`Copy ${chip.label}`}
                    className="ml-2 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Billed
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(financialSummary.totalBilled, currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Excludes voided invoices
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Paid
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {formatCurrency(financialSummary.totalPaid, currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {payments.filter((p) => !p.isVoided).length} active payment
            {payments.filter((p) => !p.isVoided).length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Outstanding Balance
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={cn(
              "mt-3 text-2xl font-bold tracking-tight tabular-nums",
              financialSummary.outstandingBalance > 0
                ? "text-rose-700"
                : "text-slate-900"
            )}
          >
            {formatCurrency(
              financialSummary.outstandingBalance,
              currencySymbol
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sum of unpaid &amp; partial bills
          </p>
        </div>
      </div>

      {/* Tabbed Billing & Payment History */}
      <Tabs defaultValue="bills" className="space-y-4">
        <TabsList className="bg-slate-200/70">
          <TabsTrigger value="bills">
            Billing History ({bills.length})
          </TabsTrigger>
          <TabsTrigger value="payments">
            Payment History ({payments.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="bills">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {bills.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <FileText className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No bills generated yet
                </h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Monthly and ad-hoc bills created for this subscriber will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="border-slate-200 hover:bg-slate-50">
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Bill #
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Month / Description
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Due Date
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Status
                      </TableHead>
                      <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Total
                      </TableHead>
                      <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Paid
                      </TableHead>
                      <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Remaining
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.map((bill) => (
                      <TableRow
                        key={bill.id}
                        className="border-slate-100 transition-colors hover:bg-slate-50/80"
                      >
                        <TableCell className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                          {bill.billNumber}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <p className="text-sm font-medium text-slate-900">
                            {bill.description}
                          </p>
                          {bill.billingMonth && (
                            <p className="font-mono text-xs text-slate-500">
                              Cycle {bill.billingMonth}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                          {format(new Date(bill.dueDate), "dd MMM yyyy")}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                              BILL_STATUS_CLASSES[bill.status]
                            )}
                          >
                            {bill.status}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right font-medium text-slate-900 tabular-nums">
                          {formatCurrency(bill.totalAmount, currencySymbol)}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right text-emerald-700 tabular-nums">
                          {formatCurrency(bill.paidAmount, currencySymbol)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "px-4 py-3 text-right font-semibold tabular-nums",
                            bill.remainingBalance > 0
                              ? "text-rose-700"
                              : "text-slate-700"
                          )}
                        >
                          {formatCurrency(
                            bill.remainingBalance,
                            currencySymbol
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="payments">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {payments.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Receipt className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No payments recorded yet
                </h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  All cash, bank transfer, and wallet collections for this subscriber will appear here with collector attribution.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="border-slate-200 hover:bg-slate-50">
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Receipt #
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Date / Time
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Bill #
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Method &amp; Ref
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Collected By
                      </TableHead>
                      <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Amount
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((payment) => (
                      <TableRow
                        key={payment.id}
                        className="border-slate-100 transition-colors hover:bg-slate-50/80"
                      >
                        <TableCell className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                          {payment.receiptNumber}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                          {format(
                            new Date(payment.paidAt),
                            "dd MMM yyyy, hh:mm a"
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3 font-mono text-xs text-slate-700">
                          {payment.billNumber}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                            {formatPaymentMethod(payment.paymentMethod)}
                          </span>
                          {payment.referenceNumber && (
                            <span className="ml-1.5 font-mono text-slate-400">
                              ({payment.referenceNumber})
                            </span>
                          )}
                          {payment.isVoided && (
                            <span className="ml-1.5 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              Voided
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">
                              {payment.collectedByName
                                .trim()
                                .charAt(0)
                                .toUpperCase()}
                            </span>
                            {payment.collectedByName}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(payment.amount, currencySymbol)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <SubscriberFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        subscriber={subscriber}
        areas={areas}
        packages={packages}
        currencySymbol={currencySymbol}
      />
    </div>
  );
}
