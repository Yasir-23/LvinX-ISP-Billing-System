"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationStatus } from "@prisma/client";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Building2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  LogIn,
  Power,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createOrganizationAdmin,
  resetOrganizationUserPassword,
  startImpersonation,
  toggleOrganizationStatus,
  toggleOrganizationUserStatus,
} from "@/actions/super-admin";
import { clearSessionTimeoutStorage } from "@/components/auth/SessionTimeoutGuard";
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
import type { OrganizationDetailData, OrganizationUserItem } from "@/types";

interface OrganizationDetailClientProps {
  detail: OrganizationDetailData;
}

function formatMoney(amount: number, currencySymbol: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currencySymbol} ${formatted}`;
}

export function OrganizationDetailClient({
  detail,
}: OrganizationDetailClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const { organization, setting, summary, users } = detail;
  const isOrgActive = organization.status === OrganizationStatus.ACTIVE;

  const [orgToggleOpen, setOrgToggleOpen] = useState(false);

  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminFormError, setAdminFormError] = useState<string | null>(null);

  const [userToggleTarget, setUserToggleTarget] =
    useState<OrganizationUserItem | null>(null);

  const [resetTarget, setResetTarget] = useState<OrganizationUserItem | null>(
    null
  );
  const [newPassword, setNewPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const openAddAdminModal = () => {
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setShowAdminPassword(false);
    setAdminFormError(null);
    setAddAdminOpen(true);
  };

  const openResetModal = (user: OrganizationUserItem) => {
    setResetTarget(user);
    setNewPassword("");
    setShowResetPassword(false);
    setResetError(null);
  };

  const handleConfirmOrgToggle = () => {
    startTransition(async () => {
      const result = await toggleOrganizationStatus(organization.id);
      if (!result.success) {
        toast.error(result.error);
        setOrgToggleOpen(false);
        return;
      }

      toast.success(
        `${result.data.name} is now ${result.data.status === OrganizationStatus.ACTIVE ? "Active" : "Suspended"}.`
      );
      setOrgToggleOpen(false);
      router.refresh();
    });
  };

  const handleCreateAdminSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAdminFormError(null);

    startTransition(async () => {
      const result = await createOrganizationAdmin(organization.id, {
        fullName,
        email,
        phone,
        password,
        isActive: true,
      });

      if (!result.success) {
        setAdminFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(`Admin "${result.data.fullName}" added to ${organization.name}.`);
      setAddAdminOpen(false);
      router.refresh();
    });
  };

  const handleConfirmUserToggle = () => {
    if (!userToggleTarget) return;
    const target = userToggleTarget;

    startTransition(async () => {
      const result = await toggleOrganizationUserStatus(
        organization.id,
        target.id
      );
      if (!result.success) {
        toast.error(result.error);
        setUserToggleTarget(null);
        return;
      }

      toast.success(
        `${result.data.fullName} has been ${result.data.isActive ? "activated" : "deactivated"}.`
      );
      setUserToggleTarget(null);
      router.refresh();
    });
  };

  const handleResetPasswordSubmit = (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!resetTarget) return;
    setResetError(null);

    startTransition(async () => {
      const result = await resetOrganizationUserPassword(
        organization.id,
        resetTarget.id,
        newPassword
      );

      if (!result.success) {
        setResetError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(`Password updated for ${result.data.fullName}.`);
      setResetTarget(null);
      router.refresh();
    });
  };

  const handleLoginAsAdmin = (member: OrganizationUserItem) => {
    startTransition(async () => {
      const result = await startImpersonation(organization.id, member.id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      clearSessionTimeoutStorage();
      window.location.assign(result.data.redirectTo);
    });
  };

  return (
    <div className="space-y-6">
      {/* Back link + Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/super-admin"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "-ml-2 text-slate-600 hover:text-slate-900"
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Organizations
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Building2 className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              {organization.name}
            </h2>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
              {organization.slug}
            </span>
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                isOrgActive
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border border-rose-200 bg-rose-50 text-rose-700"
              )}
            >
              {isOrgActive ? "Active" : "Suspended"}
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Created {format(new Date(organization.createdAt), "MMM d, yyyy")}
            {" · "}
            Currency: <span className="font-medium text-slate-700">{summary.currencySymbol}</span>
            {setting?.phone ? ` · Phone: ${setting.phone}` : ""}
            {setting?.address ? ` · ${setting.address}` : ""}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={() => setOrgToggleOpen(true)}
          className={
            isOrgActive
              ? "border-amber-200 bg-white text-amber-700 hover:bg-amber-50"
              : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
          }
        >
          <Power className="h-4 w-4" />
          {isOrgActive ? "Suspend ISP" : "Activate ISP"}
        </Button>
      </div>

      {/* Billing Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            {summary.totalSubscribers.toLocaleString("en-US")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.activeSubscribers.toLocaleString("en-US")} currently active
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Unpaid Bills
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.unpaidBillsCount.toLocaleString("en-US")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Unpaid or partially paid bills
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Pending Balance
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(summary.unpaidAmount, summary.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Outstanding subscriber balance
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Total Collected
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Banknote className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(summary.totalCollected, summary.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            All-time active payments
          </p>
        </div>
      </div>

      {/* Admins & Staff Table */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Admins &amp; Staff Accounts
            </h3>
            <p className="text-xs text-slate-500">
              Manage ISP administrators and cashiers, toggle access, or reset forgotten passwords.
            </p>
          </div>

          <Button
            type="button"
            onClick={openAddAdminModal}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Add New Admin
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {users.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-900">
                No staff accounts found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add an Admin account so this ISP can sign in and manage billing.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow className="border-slate-200 hover:bg-slate-50">
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Full Name
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Email
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Phone
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Role
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Status
                    </TableHead>
                    <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((member) => (
                    <TableRow
                      key={member.id}
                      className="border-slate-100 transition-colors hover:bg-slate-50/80"
                    >
                      <TableCell className="px-4 py-3 font-medium text-slate-900">
                        {member.fullName}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-sm text-slate-600">
                        {member.email || "—"}
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-xs text-slate-600">
                        {member.phone || "—"}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            member.role === "ADMIN"
                              ? "border border-indigo-200 bg-indigo-50 text-indigo-700"
                              : "border border-sky-200 bg-sky-50 text-sky-700"
                          )}
                        >
                          {member.role}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={
                            member.isActive
                              ? "inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                              : "inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                          }
                        >
                          {member.isActive ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {member.role === "ADMIN" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                isPending || !member.isActive || !isOrgActive
                              }
                              title={
                                !isOrgActive
                                  ? "Activate this ISP before logging in as Admin"
                                  : !member.isActive
                                    ? "Activate this Admin account before logging in"
                                    : `Log in as ${member.fullName}`
                              }
                              onClick={() => handleLoginAsAdmin(member)}
                              className="border-indigo-200 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-100"
                            >
                              <LogIn className="h-3.5 w-3.5" />
                              Login as Admin
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => openResetModal(member)}
                            className="border-slate-200 text-slate-700"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset Password
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => setUserToggleTarget(member)}
                            className={
                              member.isActive
                                ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                            {member.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* Add New Admin Dialog */}
      <Dialog open={addAdminOpen} onOpenChange={setAddAdminOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New ISP Admin</DialogTitle>
            <DialogDescription>
              Create an administrator account for {organization.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAdminSubmit} className="space-y-4">
            {adminFormError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {adminFormError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-admin-name">Full Name</Label>
              <Input
                id="new-admin-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Usman Tariq"
                disabled={isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-admin-email">Email</Label>
              <Input
                id="new-admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@isp.local"
                disabled={isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-admin-phone">Phone (Optional)</Label>
              <Input
                id="new-admin-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03001234567"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-admin-password">Password</Label>
              <div className="relative">
                <Input
                  id="new-admin-password"
                  type={showAdminPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  disabled={isPending}
                  required
                  minLength={6}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((prev) => !prev)}
                  aria-label={
                    showAdminPassword ? "Hide password" : "Show password"
                  }
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                >
                  {showAdminPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddAdminOpen(false)}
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
                Create Admin
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {resetTarget?.fullName} ({resetTarget?.role}).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
            {resetError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {resetError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reset-new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="reset-new-password"
                  type={showResetPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  disabled={isPending}
                  required
                  minLength={6}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  aria-label={
                    showResetPassword ? "Hide password" : "Show password"
                  }
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                >
                  {showResetPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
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
                Save Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Organization Suspend / Activate Confirmation */}
      <AlertDialog open={orgToggleOpen} onOpenChange={setOrgToggleOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isOrgActive
                ? `Suspend "${organization.name}"?`
                : `Activate "${organization.name}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isOrgActive
                ? "Suspending this ISP immediately blocks all staff logins and active sessions for this organization."
                : "Activating this ISP restores access for its active Admin and Cashier accounts."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmOrgToggle}
              disabled={isPending}
              className={
                isOrgActive
                  ? "bg-amber-600 text-white hover:bg-amber-700"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {isOrgActive ? "Suspend ISP" : "Activate ISP"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* User Activate / Deactivate Confirmation */}
      <AlertDialog
        open={Boolean(userToggleTarget)}
        onOpenChange={(open) => {
          if (!open) setUserToggleTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {userToggleTarget?.isActive
                ? `Deactivate "${userToggleTarget?.fullName}"?`
                : `Activate "${userToggleTarget?.fullName}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {userToggleTarget?.isActive
                ? "Deactivated users cannot sign in until reactivated."
                : "Reactivated users can sign in again with their credentials."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmUserToggle}
              disabled={isPending}
              className={
                userToggleTarget?.isActive
                  ? "bg-amber-600 text-white hover:bg-amber-700"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {userToggleTarget?.isActive ? "Deactivate" : "Activate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
