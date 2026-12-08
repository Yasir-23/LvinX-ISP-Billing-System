"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createArea, deleteArea, updateArea } from "@/actions/areas";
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
import { Textarea } from "@/components/ui/textarea";
import type { AreaItem } from "@/types";

interface AreasManagerProps {
  initialAreas: AreaItem[];
}

export function AreasManager({ initialAreas }: AreasManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<AreaItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AreaItem | null>(null);

  const openCreateModal = () => {
    setEditingArea(null);
    setName("");
    setDescription("");
    setIsActive("true");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditModal = (area: AreaItem) => {
    setEditingArea(area);
    setName(area.name);
    setDescription(area.description ?? "");
    setIsActive(area.isActive ? "true" : "false");
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const payload = {
        name,
        description,
        isActive: isActive === "true",
      };

      const result = editingArea
        ? await updateArea(editingArea.id, payload)
        : await createArea(payload);

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(
        editingArea
          ? `Area "${result.data.name}" updated.`
          : `Area "${result.data.name}" created.`
      );
      setDialogOpen(false);
      router.refresh();
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;

    startTransition(async () => {
      const result = await deleteArea(target.id);
      if (!result.success) {
        toast.error(result.error);
        setDeleteTarget(null);
        return;
      }

      toast.success(`Area "${target.name}" deleted.`);
      setDeleteTarget(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Areas / Zones
          </h2>
          <p className="text-sm text-slate-500">
            Organize service neighborhoods and recovery zones for subscriber grouping.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Area
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {initialAreas.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <MapPin className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No service areas yet
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Create your first area or neighborhood zone before assigning subscribers.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Area
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="border-slate-200 hover:bg-slate-50">
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Area Name
                  </TableHead>
                  <TableHead className="px-4 py-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Description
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
                {initialAreas.map((area) => (
                  <TableRow
                    key={area.id}
                    className="border-slate-100 transition-colors hover:bg-slate-50/80"
                  >
                    <TableCell className="px-4 py-3 font-medium text-slate-900">
                      {area.name}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-slate-500">
                      {area.description || "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                      {area.subscribersCount}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          area.isActive
                            ? "inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                            : "inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                        }
                      >
                        {area.isActive ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(area)}
                          className="border-slate-200 text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDeleteTarget(area)}
                          className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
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

      {/* Add / Edit Area Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {editingArea ? "Edit Area" : "Add New Area"}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              {editingArea
                ? "Update area name, description, or active status."
                : "Create a geographic zone or sector for subscriber grouping."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="area-name">Area Name</Label>
              <Input
                id="area-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Sector G-11"
                required
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="area-description">Description (Optional)</Label>
              <Textarea
                id="area-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes about this coverage area"
                rows={3}
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="area-status">Status</Label>
              <Select
                value={isActive}
                onValueChange={(value) => setIsActive(value ?? "true")}
                disabled={isPending}
              >
                <SelectTrigger id="area-status" className="w-full bg-white">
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
                {editingArea ? "Save Changes" : "Create Area"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Area Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Area?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-medium text-slate-900">
                {deleteTarget?.name}
              </span>
              ? Areas with assigned subscribers cannot be deleted and must be deactivated instead.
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
              Delete Area
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
