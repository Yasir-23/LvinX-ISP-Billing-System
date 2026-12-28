"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Power,
  UserCog,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { createStaff, toggleStaffActive, updateStaff } from "@/actions/staff";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { StaffItem } from "@/types";

interface StaffManagerProps {
  initialStaff: StaffItem[];
  currentUserId: string;
}

export function StaffManager({
  initialStaff,
  currentUserId,
}: StaffManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState("true");
  const [formError, setFormError] = useState<string | null>(null);

  const [toggleTarget, setToggleTarget] = useState<StaffItem | null>(null);

  const openCreateModal = () => {
    setEditingStaff(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setShowPassword(false);
    setIsActive("true");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditModal = (staff: StaffItem) => {
    setEditingStaff(staff);
    setFullName(staff.fullName);
    setEmail(staff.email ?? "");
    setPhone(staff.phone ?? "");
    setPassword("");
    setShowPassword(false);
    setIsActive(staff.isActive ? "true" : "false");
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (editingStaff && editingStaff.role === "SUPER_ADMIN") {
      setFormError("Super Admin accounts cannot be edited here.");
      return;
    }

    startTransition(async () => {
      const result = editingStaff
        ? await updateStaff({
            id: editingStaff.id,
            fullName,
            email,
            phone,
            password,
            role: editingStaff.role === "ADMIN" ? "ADMIN" : "CASHIER",
            isActive: isActive === "true",
          })
        : await createStaff({
            fullName,
            email,
            phone,
            password,
            role: "CASHIER",
            isActive: isActive === "true",
          });

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(
        editingStaff
          ? `Staff account "${result.data.fullName}" updated.`
          : `Staff account "${result.data.fullName}" created.`
      );
      setDialogOpen(false);
      router.refresh();
    });
  };

  const handleConfirmToggle = () => {
    if (!toggleTarget) return;
    const target = toggleTarget;

    startTransition(async () => {
      const result = await toggleStaffActive(target.id);
      if (!result.success) {
        toast.error(result.error);
        setToggleTarget(null);
        return;
      }

      toast.success(
        `${result.data.fullName} has been ${result.data.isActive ? "activated" : "deactivated"}.`
      );
      setToggleTarget(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Staff &amp; Collectors
          </h2>
          <p className="text-sm text-slate-500">
            Manage Admin and Cashier accounts, login credentials, and account status.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="bg-blue-600 text-white hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" />
          Add Staff
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {initialStaff.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <UserCog className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No staff accounts found
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Add staff collectors so every recorded payment is attributed accurately.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
            >
              <UserPlus className="h-4 w-4" />
              Add Staff
            </Button>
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
                {initialStaff.map((member) => {
                  const isCurrentUser = member.id === currentUserId;
                  return (
                    <TableRow
                      key={member.id}
                      className="border-slate-100 transition-colors hover:bg-slate-50/80"
                    >
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                            {member.fullName.trim().charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium text-slate-900">
                            {member.fullName}
                          </span>
                          {isCurrentUser && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              You
                            </span>
                          )}
                        </div>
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
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(member)}
                            className="border-slate-200 text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending || isCurrentUser}
                            title={
                              isCurrentUser
                                ? "You cannot deactivate your own active session"
                                : undefined
                            }
                            onClick={() => setToggleTarget(member)}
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
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {editingStaff ? "Edit Staff Account" : "Add Staff Account"}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              {editingStaff
                ? "Update staff profile, account status, or reset their password."
                : "Create a Cashier / Collector account with email and/or phone login."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="staff-name">Full Name</Label>
              <Input
                id="staff-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Ejaz Ahmed"
                required
                disabled={isPending}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-email">Email</Label>
                <Input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ejaz@isp.local"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-phone">Phone Number</Label>
                <Input
                  id="staff-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03002222222"
                  disabled={isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-password">
                {editingStaff
                  ? "New Password (leave blank to keep current)"
                  : "Password"}
              </Label>
              <div className="relative">
                <Input
                  id="staff-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    editingStaff
                      ? "Leave blank to keep existing"
                      : "Minimum 6 characters"
                  }
                  required={!editingStaff}
                  disabled={isPending}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <div className="flex h-8 w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm">
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                      (editingStaff?.role ?? "CASHIER") === "ADMIN"
                        ? "border border-indigo-200 bg-indigo-50 text-indigo-700"
                        : "border border-sky-200 bg-sky-50 text-sky-700"
                    )}
                  >
                    {editingStaff ? editingStaff.role : "CASHIER"}
                  </span>
                  <span className="text-[11px] text-slate-400">Locked</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-status">Status</Label>
                <Select
                  value={isActive}
                  onValueChange={(value) => setIsActive(value ?? "true")}
                  disabled={
                    isPending || editingStaff?.id === currentUserId
                  }
                >
                  <SelectTrigger id="staff-status" className="w-full bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Active</SelectItem>
                    <SelectItem value="false">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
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
                {editingStaff ? "Save Changes" : "Create Staff"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activate / Deactivate Confirmation */}
      <AlertDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggleTarget?.isActive
                ? "Deactivate Staff Account?"
                : "Activate Staff Account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggleTarget?.isActive
                ? `${toggleTarget.fullName} will be immediately blocked from signing in. Historical payment records collected by them are preserved.`
                : `${toggleTarget?.fullName} will be able to sign in again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmToggle}
              disabled={isPending}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
