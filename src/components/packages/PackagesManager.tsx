"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Package as PackageIcon, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createPackage,
  deletePackage,
  togglePackageStatus,
  updatePackage,
} from "@/actions/packages";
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
import type { PackageItem } from "@/types";

interface PackagesManagerProps {
  initialPackages: PackageItem[];
  currencySymbol: string;
}

function formatPrice(amount: number, currencySymbol: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currencySymbol} ${formatted}`;
}

export function PackagesManager({
  initialPackages,
  currencySymbol,
}: PackagesManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<PackageItem | null>(null);
  const [name, setName] = useState("");
  const [speedLabel, setSpeedLabel] = useState("");
  const [monthlyPrice, setMonthlyPrice] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PackageItem | null>(null);

  const openCreateModal = () => {
    setEditingPkg(null);
    setName("");
    setSpeedLabel("");
    setMonthlyPrice("");
    setIsActive("true");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditModal = (pkg: PackageItem) => {
    setEditingPkg(pkg);
    setName(pkg.name);
    setSpeedLabel(pkg.speedLabel);
    setMonthlyPrice(String(pkg.monthlyPrice));
    setIsActive(pkg.isActive ? "true" : "false");
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedPrice = Number(monthlyPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError("Monthly price must be greater than 0.");
      return;
    }

    startTransition(async () => {
      const payload = {
        name,
        speedLabel,
        monthlyPrice: parsedPrice,
        isActive: isActive === "true",
      };

      const result = editingPkg
        ? await updatePackage(editingPkg.id, payload)
        : await createPackage(payload);

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(
        editingPkg
          ? `Package "${result.data.name}" updated.`
          : `Package "${result.data.name}" created.`
      );
      setDialogOpen(false);
      router.refresh();
    });
  };

  const handleToggleStatus = (pkg: PackageItem) => {
    startTransition(async () => {
      const result = await togglePackageStatus(pkg.id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `Package "${result.data.name}" ${result.data.isActive ? "activated" : "deactivated"}.`
      );
      router.refresh();
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;

    startTransition(async () => {
      const result = await deletePackage(target.id);
      if (!result.success) {
        toast.error(result.error);
        setDeleteTarget(null);
        return;
      }

      toast.success(`Package "${target.name}" deleted.`);
      setDeleteTarget(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Internet Packages
          </h2>
          <p className="text-sm text-slate-500">
            Configure broadband plans and monthly rates. Price updates affect future bills only.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Package
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {initialPackages.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <PackageIcon className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No internet packages yet
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Add your first broadband or fiber plan with a monthly rate.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Package
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="border-slate-200 hover:bg-slate-50">
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Package Name
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Speed
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Monthly Price
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Subscribers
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
                {initialPackages.map((pkg) => (
                  <TableRow
                    key={pkg.id}
                    className="border-slate-100 transition-colors hover:bg-slate-50/80"
                  >
                    <TableCell className="px-4 py-3 font-medium text-slate-900">
                      {pkg.name}
                    </TableCell>
                    <TableCell className="px-4 py-3 font-mono text-xs text-slate-600">
                      {pkg.speedLabel}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatPrice(pkg.monthlyPrice, currencySymbol)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                      {pkg.subscribersCount}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          pkg.isActive
                            ? "inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                            : "inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                        }
                      >
                        {pkg.isActive ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(pkg)}
                          className="border-slate-200 text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleToggleStatus(pkg)}
                          className="border-slate-200 text-slate-700"
                        >
                          <Power className="h-3.5 w-3.5" />
                          {pkg.isActive ? "Deactivate" : "Activate"}
                        </Button>
                        {pkg.subscribersCount === 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => setDeleteTarget(pkg)}
                            className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Add / Edit Package Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {editingPkg ? "Edit Package" : "Add Internet Package"}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              {editingPkg
                ? "Updating price affects future generated bills only."
                : "Create a broadband plan with speed label and monthly rate."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="pkg-name">Package Name</Label>
              <Input
                id="pkg-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., 25 Mbps Fiber"
                required
                disabled={isPending}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pkg-speed">Speed Label</Label>
                <Input
                  id="pkg-speed"
                  value={speedLabel}
                  onChange={(e) => setSpeedLabel(e.target.value)}
                  placeholder="e.g., 25 Mbps"
                  required
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pkg-price">
                  Monthly Price ({currencySymbol})
                </Label>
                <Input
                  id="pkg-price"
                  type="number"
                  step="0.01"
                  min="1"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  placeholder="3000"
                  required
                  disabled={isPending}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pkg-status">Status</Label>
              <Select
                value={isActive}
                onValueChange={(value) => setIsActive(value ?? "true")}
                disabled={isPending}
              >
                <SelectTrigger id="pkg-status" className="w-full bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Active</SelectItem>
                  <SelectItem value="false">Inactive</SelectItem>
                </SelectContent>
              </Select>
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
                {editingPkg ? "Save Changes" : "Create Package"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Unused Package Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Package?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-medium text-slate-900">
                {deleteTarget?.name}
              </span>
              ? Packages with assigned subscribers cannot be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isPending}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Package
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
