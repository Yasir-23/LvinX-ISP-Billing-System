"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateCompanySettings } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CompanySettingData } from "@/types";

interface SettingsFormProps {
  initialSettings: CompanySettingData;
}

export function SettingsForm({ initialSettings }: SettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [ispName, setIspName] = useState(initialSettings.ispName);
  const [phone, setPhone] = useState(initialSettings.phone ?? "");
  const [address, setAddress] = useState(initialSettings.address ?? "");
  const [currencySymbol, setCurrencySymbol] = useState(
    initialSettings.currencySymbol
  );
  const [receiptFooter, setReceiptFooter] = useState(
    initialSettings.receiptFooter ?? ""
  );
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const result = await updateCompanySettings({
        ispName,
        phone,
        address,
        currencySymbol,
        receiptFooter,
      });

      if (!result.success) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Company settings updated.");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          ISP Company Settings
        </h2>
        <p className="text-sm text-slate-500">
          Configure your ISP branding, currency symbol, and receipt footer details.
        </p>
      </div>

      <Card className="max-w-2xl border border-slate-200 bg-white shadow-xs ring-0">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-slate-900">
                Organization &amp; Receipt Profile
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Changes apply immediately to the sidebar, dashboard, and generated receipts.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="settings-isp-name">ISP / Company Name</Label>
                <Input
                  id="settings-isp-name"
                  value={ispName}
                  onChange={(e) => setIspName(e.target.value)}
                  placeholder="FastNet ISP"
                  required
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-phone">Support Phone</Label>
                <Input
                  id="settings-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="051-111-222-333"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-currency">Currency Symbol</Label>
                <Input
                  id="settings-currency"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  placeholder="PKR"
                  required
                  disabled={isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-address">Office Address</Label>
              <Input
                id="settings-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Main Boulevard, Blue Area, Islamabad"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-footer">Receipt Footer Message</Label>
              <Textarea
                id="settings-footer"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                placeholder="Thank you for your payment!"
                rows={3}
                disabled={isPending}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={isPending}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save Settings
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
