"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SubscriberStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createSubscriber, updateSubscriber } from "@/actions/subscribers";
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
import { Textarea } from "@/components/ui/textarea";
import type { SelectOptionItem, SubscriberListItem } from "@/types";

interface SubscriberFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscriber?: SubscriberListItem | null;
  areas: SelectOptionItem[];
  packages: SelectOptionItem[];
  currencySymbol: string;
  onSuccess?: () => void;
}

const STATUS_ITEMS: Array<{ value: SubscriberStatus; label: string }> = [
  { value: "ACTIVE", label: "ACTIVE" },
  { value: "SUSPENDED", label: "SUSPENDED" },
  { value: "DISCONNECTED", label: "DISCONNECTED" },
];

export function SubscriberFormDialog({
  open,
  onOpenChange,
  subscriber,
  areas,
  packages,
  currencySymbol,
  onSuccess,
}: SubscriberFormDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [cnicOrNationalId, setCnicOrNationalId] = useState("");
  const [address, setAddress] = useState("");
  const [areaId, setAreaId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [status, setStatus] = useState<SubscriberStatus>("ACTIVE");
  const [pppoeUsername, setPppoeUsername] = useState("");
  const [macAddress, setMacAddress] = useState("");
  const [onuSerial, setOnuSerial] = useState("");
  const [staticIp, setStaticIp] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const areaOptions = useMemo(() => {
    const filtered = areas.filter(
      (a) => a.isActive || (subscriber ? a.id === subscriber.areaId : false)
    );
    if (subscriber && !filtered.some((a) => a.id === subscriber.areaId)) {
      filtered.unshift({
        id: subscriber.areaId,
        name: subscriber.areaName,
        isActive: false,
      });
    }
    return filtered.map((area) => ({
      value: area.id,
      label: area.isActive ? area.name : `${area.name} (Inactive)`,
    }));
  }, [areas, subscriber]);

  const packageOptions = useMemo(() => {
    const filtered = packages.filter(
      (p) => p.isActive || (subscriber ? p.id === subscriber.packageId : false)
    );
    if (subscriber && !filtered.some((p) => p.id === subscriber.packageId)) {
      filtered.unshift({
        id: subscriber.packageId,
        name: subscriber.packageName,
        subtitle: `${subscriber.packageSpeedLabel} · ${currencySymbol} ${subscriber.packageMonthlyPrice.toLocaleString("en-US")}`,
        isActive: false,
      });
    }
    return filtered.map((pkg) => {
      const baseLabel = pkg.subtitle
        ? `${pkg.name} (${pkg.subtitle})`
        : pkg.name;
      return {
        value: pkg.id,
        label: pkg.isActive ? baseLabel : `${baseLabel} (Inactive)`,
      };
    });
  }, [packages, subscriber, currencySymbol]);

  const areaLabelMap = useMemo(
    () => new Map(areaOptions.map((item) => [item.value, item.label])),
    [areaOptions]
  );

  const packageLabelMap = useMemo(
    () => new Map(packageOptions.map((item) => [item.value, item.label])),
    [packageOptions]
  );

  useEffect(() => {
    if (!open) return;

    if (subscriber) {
      setFullName(subscriber.fullName);
      setPhone(subscriber.phone);
      setCnicOrNationalId(subscriber.cnicOrNationalId ?? "");
      setAddress(subscriber.address ?? "");
      setAreaId(subscriber.areaId);
      setPackageId(subscriber.packageId);
      setCustomPrice(
        subscriber.customPrice !== null ? String(subscriber.customPrice) : ""
      );
      setStatus(subscriber.status);
      setPppoeUsername(subscriber.pppoeUsername ?? "");
      setMacAddress(subscriber.macAddress ?? "");
      setOnuSerial(subscriber.onuSerial ?? "");
      setStaticIp(subscriber.staticIp ?? "");
      setNotes(subscriber.notes ?? "");
    } else {
      const defaultArea = areas.find((a) => a.isActive)?.id ?? "";
      const defaultPackage = packages.find((p) => p.isActive)?.id ?? "";
      setFullName("");
      setPhone("");
      setCnicOrNationalId("");
      setAddress("");
      setAreaId(defaultArea);
      setPackageId(defaultPackage);
      setCustomPrice("");
      setStatus("ACTIVE");
      setPppoeUsername("");
      setMacAddress("");
      setOnuSerial("");
      setStaticIp("");
      setNotes("");
    }
    setFormError(null);
  }, [open, subscriber, areas, packages]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    let parsedCustomPrice: number | null = null;
    if (customPrice.trim() !== "") {
      const num = Number(customPrice);
      if (!Number.isFinite(num) || num <= 0) {
        setFormError("Custom price override must be greater than 0.");
        return;
      }
      parsedCustomPrice = num;
    }

    startTransition(async () => {
      const payload = {
        fullName,
        phone,
        cnicOrNationalId,
        address,
        areaId,
        packageId,
        customPrice: parsedCustomPrice,
        pppoeUsername,
        macAddress,
        onuSerial,
        staticIp,
        status,
        notes,
      };

      const result = subscriber
        ? await updateSubscriber(subscriber.id, payload)
        : await createSubscriber(payload);

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success(
        subscriber
          ? `Subscriber "${result.data.fullName}" updated.`
          : `Subscriber "${result.data.fullName}" created.`
      );
      onOpenChange(false);
      onSuccess?.();
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-white sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-slate-900">
            {subscriber ? "Edit Subscriber" : "Add New Subscriber"}
          </DialogTitle>
          <DialogDescription className="text-slate-500">
            {subscriber
              ? "Update customer contact details, zone, plan, status, or network references."
              : "Onboard a new ISP subscriber with zone, package, and optional network reference details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {formError}
            </div>
          )}

          {/* Personal & Contact Info */}
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Personal &amp; Contact Information
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sub-name">Full Name *</Label>
                <Input
                  id="sub-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Tariq Mahmood"
                  required
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-phone">Phone Number *</Label>
                <Input
                  id="sub-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  required
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-cnic">CNIC / National ID</Label>
                <Input
                  id="sub-cnic"
                  value={cnicOrNationalId}
                  onChange={(e) => setCnicOrNationalId(e.target.value)}
                  placeholder="61101-1234567-1"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-address">Street Address</Label>
                <Input
                  id="sub-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House 12, Street 4"
                  disabled={isPending}
                />
              </div>
            </div>
          </div>

          {/* Plan & Zone */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Service Zone &amp; Plan
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sub-area">Area / Zone *</Label>
                <Select
                  value={areaId}
                  items={areaOptions}
                  onValueChange={(value) => setAreaId(value ?? "")}
                  disabled={isPending}
                >
                  <SelectTrigger
                    id="sub-area"
                    aria-label="Area / Zone"
                    className="w-full bg-white"
                  >
                    <SelectValue placeholder="Select an area">
                      {areaLabelMap.get(areaId) ?? "Select an area"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {areaOptions.map((area) => (
                      <SelectItem key={area.value} value={area.value}>
                        {area.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-package">Internet Package *</Label>
                <Select
                  value={packageId}
                  items={packageOptions}
                  onValueChange={(value) => setPackageId(value ?? "")}
                  disabled={isPending}
                >
                  <SelectTrigger
                    id="sub-package"
                    aria-label="Internet Package"
                    className="w-full bg-white"
                  >
                    <SelectValue placeholder="Select a package">
                      {packageLabelMap.get(packageId) ?? "Select a package"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {packageOptions.map((pkg) => (
                      <SelectItem key={pkg.value} value={pkg.value}>
                        {pkg.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-custom-price">
                  Custom Price Override ({currencySymbol})
                </Label>
                <Input
                  id="sub-custom-price"
                  type="number"
                  step="0.01"
                  min="1"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="Leave blank to use package rate"
                  disabled={isPending}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-status">Connection Status *</Label>
                <Select
                  value={status}
                  items={STATUS_ITEMS}
                  onValueChange={(value) =>
                    setStatus((value as SubscriberStatus) ?? "ACTIVE")
                  }
                  disabled={isPending}
                >
                  <SelectTrigger
                    id="sub-status"
                    aria-label="Connection Status"
                    className="w-full bg-white"
                  >
                    <SelectValue>{status}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Network Reference */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Network Reference (Plain Text)
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sub-pppoe">PPPoE Username</Label>
                <Input
                  id="sub-pppoe"
                  value={pppoeUsername}
                  onChange={(e) => setPppoeUsername(e.target.value)}
                  placeholder="e.g., tariq.g11"
                  disabled={isPending}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-mac">Router / ONU MAC Address</Label>
                <Input
                  id="sub-mac"
                  value={macAddress}
                  onChange={(e) => setMacAddress(e.target.value)}
                  placeholder="AA:BB:CC:11:22:33"
                  disabled={isPending}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-onu">ONU Serial Number</Label>
                <Input
                  id="sub-onu"
                  value={onuSerial}
                  onChange={(e) => setOnuSerial(e.target.value)}
                  placeholder="ZTEG100001"
                  disabled={isPending}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-ip">Static IP</Label>
                <Input
                  id="sub-ip"
                  value={staticIp}
                  onChange={(e) => setStaticIp(e.target.value)}
                  placeholder="10.10.1.10"
                  disabled={isPending}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sub-notes">Notes</Label>
              <Textarea
                id="sub-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional installation or billing remarks"
                rows={2}
                disabled={isPending}
              />
            </div>
          </div>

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
              disabled={isPending}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {subscriber ? "Save Changes" : "Create Subscriber"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
