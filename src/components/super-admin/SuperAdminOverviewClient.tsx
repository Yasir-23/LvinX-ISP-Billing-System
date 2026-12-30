"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationStatus } from "@prisma/client";
import { format } from "date-fns";
import {
  Banknote,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Power,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createOrganization,
  toggleOrganizationStatus,
} from "@/actions/super-admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { OrganizationListItem, PlatformOverviewData } from "@/types";

interface SuperAdminOverviewClientProps {
  overview: PlatformOverviewData;
}

function formatMoney(amount: number, currencySymbol?: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return currencySymbol ? `${currencySymbol} ${formatted}` : formatted;
}

function slugifyIspName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function SuperAdminOverviewClient({
  overview,
}: SuperAdminOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [createOpen, setCreateOpen] = useState(false);
  const [ispName, setIspName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [currencySymbol, setCurrencySymbol] = useState("Rs.");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [toggleTarget, setToggleTarget] = useState<OrganizationListItem | null>(
    null
  );

  const openCreateModal = () => {
    setIspName("");
    setSlug("");
    setSlugManuallyEdited(false);
    setCurrencySymbol("Rs.");
    setAdminName("");
    setAdminEmail("");
    setAdminPhone("");
    setAdminPassword("");
    setShowPassword(false);
    setFormError(null);
    setCreateOpen(true);
  };

  const handleIspNameChange = (value: string) => {
    setIspName(value);
    if (!slugManuallyEdited) {
      setSlug(slugifyIspName(value));
    }
  };

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const result = await createOrganization({
        ispName,
        slug,
        currencySymbol,
        adminName,
        adminEmail,
        adminPhone,
        adminPassword,
      });

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(`ISP "${result.data.name}" created successfully.`);
      setCreateOpen(false);
      router.refresh();
    });
  };

  const handleConfirmToggle = () => {
    if (!toggleTarget) return;
    const target = toggleTarget;

    startTransition(async () => {
      const result = await toggleOrganizationStatus(target.id);
      if (!result.success) {
        toast.error(result.error);
        setToggleTarget(null);
        return;
      }

      toast.success(
        `${result.data.name} is now ${result.data.status === OrganizationStatus.ACTIVE ? "Active" : "Suspended"}.`
      );
      setToggleTarget(null);
      router.refresh();
    });
  };

  const { kpis, organizations } = overview;
  const zeroRevenueFallbackCurrency =
    organizations[0]?.currencySymbol ?? "PKR";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Platform Organizations &amp; ISPs
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Provision new ISP tenants, monitor platform totals, and manage ISP access.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Create New ISP
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Total ISPs
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalOrganizations}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Registered ISP tenants on platform
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Active ISPs
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.activeOrganizations}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.totalOrganizations - kpis.activeOrganizations} suspended
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Total Subscribers
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalSubscribers.toLocaleString("en-US")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across all ISP organizations
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Total Revenue Collected
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Banknote className="h-4 w-4" />
            </div>
          </div>
          {kpis.revenueByCurrency.length === 0 ? (
            <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
              {formatMoney(0, zeroRevenueFallbackCurrency)}
            </p>
          ) : kpis.revenueByCurrency.length === 1 ? (
            <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
              {formatMoney(
                kpis.revenueByCurrency[0].amount,
                kpis.revenueByCurrency[0].currencySymbol
              )}
            </p>
          ) : (
            <div className="mt-3 space-y-1">
              {kpis.revenueByCurrency.map((entry) => (
                <p
                  key={entry.currencySymbol}
                  className="text-lg leading-tight font-bold text-slate-900 tabular-nums"
                >
                  {formatMoney(entry.amount, entry.currencySymbol)}
                </p>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Confirmed non-voided collections
          </p>
        </div>
      </div>

      {/* Organizations Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {organizations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No ISP organizations yet
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Create your first ISP tenant along with its initial Admin account.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Create New ISP
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="border-slate-200 hover:bg-slate-50">
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    ISP Name
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Slug
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Status
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Admins
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Staff
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Subscribers
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Billed / Collected
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Created
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {organizations.map((org) => {
                  const isActive = org.status === OrganizationStatus.ACTIVE;
                  return (
                    <TableRow
                      key={org.id}
                      className="border-slate-100 transition-colors hover:bg-slate-50/80"
                    >
                      <TableCell className="px-4 py-3">
                        <Link
                          href={`/super-admin/organizations/${org.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {org.name}
                        </Link>
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-xs text-slate-600">
                        {org.slug}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            isActive
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border border-rose-200 bg-rose-50 text-rose-700"
                          )}
                        >
                          {isActive ? "Active" : "Suspended"}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm text-slate-700 tabular-nums">
                        {org.adminCount}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm text-slate-700 tabular-nums">
                        {org.cashierCount}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-sm font-medium text-slate-900 tabular-nums">
                        {org.subscriberCount.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-xs tabular-nums">
                        <p className="font-medium text-slate-900">
                          {formatMoney(org.totalCollected, org.currencySymbol)}
                        </p>
                        <p className="text-slate-500">
                          of {formatMoney(org.totalBilled, org.currencySymbol)}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs text-slate-500">
                        {format(new Date(org.createdAt), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/super-admin/organizations/${org.id}`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "border-slate-200 text-slate-700"
                            )}
                          >
                            View Details
                          </Link>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => setToggleTarget(org)}
                            className={
                              isActive
                                ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                            {isActive ? "Suspend" : "Activate"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Create New ISP Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New ISP Organization</DialogTitle>
            <DialogDescription>
              Provision an isolated ISP workspace with its initial company settings and Admin user.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="isp-name">ISP Name</Label>
                <Input
                  id="isp-name"
                  value={ispName}
                  onChange={(e) => handleIspNameChange(e.target.value)}
                  placeholder="e.g., FastNet Fiber"
                  disabled={isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="isp-slug">Slug</Label>
                <Input
                  id="isp-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                  placeholder="e.g., fastnet-fiber"
                  disabled={isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="isp-currency">Currency Symbol</Label>
                <Input
                  id="isp-currency"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  placeholder="Rs."
                  disabled={isPending}
                  required
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Initial ISP Admin Account
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="admin-name">Admin Full Name</Label>
                  <Input
                    id="admin-name"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g., Ali Raza"
                    disabled={isPending}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-email">Admin Email</Label>
                  <Input
                    id="admin-email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@fastnet.pk"
                    disabled={isPending}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-phone">Admin Phone (Optional)</Label>
                  <Input
                    id="admin-phone"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="03001234567"
                    disabled={isPending}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="admin-password">Admin Password</Label>
                  <div className="relative">
                    <Input
                      id="admin-password"
                      type={showPassword ? "text" : "password"}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      disabled={isPending}
                      required
                      minLength={6}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Create ISP
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Suspend / Activate Confirmation */}
      <AlertDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggleTarget?.status === OrganizationStatus.ACTIVE
                ? `Suspend "${toggleTarget?.name}"?`
                : `Activate "${toggleTarget?.name}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggleTarget?.status === OrganizationStatus.ACTIVE
                ? "Suspending this ISP will immediately block all of its Admin and Cashier accounts from logging in or accessing data."
                : "Activating this ISP will restore login and billing access for its active staff accounts."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmToggle}
              disabled={isPending}
              className={
                toggleTarget?.status === OrganizationStatus.ACTIVE
                  ? "bg-amber-600 text-white hover:bg-amber-700"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {toggleTarget?.status === OrganizationStatus.ACTIVE
                ? "Suspend ISP"
                : "Activate ISP"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
