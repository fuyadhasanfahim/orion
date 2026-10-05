"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";

const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;
const MONEY = /^\d{1,8}(\.\d{1,2})?$/;

// Owner only (the server refuses anyone else): an admin must not be able to
// raise the very limit that's meant to check them.
export function FraudControlsCard({
  maxDiscountPercent,
  cashVarianceThreshold,
  queryKey,
}: {
  maxDiscountPercent: string;
  cashVarianceThreshold: string;
  queryKey: readonly unknown[];
}) {
  const queryClient = useQueryClient();
  const [discount, setDiscount] = React.useState(String(Number(maxDiscountPercent)));
  const [variance, setVariance] = React.useState(String(Number(cashVarianceThreshold)));
  const [busy, setBusy] = React.useState(false);
  const dirty = Number(discount) !== Number(maxDiscountPercent) || Number(variance) !== Number(cashVarianceThreshold);

  async function save() {
    if (!PERCENT.test(discount) || Number(discount) > 100) return toast.error("Discount limit must be 0–100%.");
    if (!MONEY.test(variance)) return toast.error("Enter the cash threshold in taka, like 500.");
    setBusy(true);
    try {
      const saved = await api.patch("/api/settings/hotel", {
        maxDiscountPercent: discount,
        cashVarianceThreshold: variance,
      });
      queryClient.setQueryData(queryKey, saved);
      toast.success("Fraud controls saved.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save fraud controls.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-accent" aria-hidden="true" /> Fraud controls
        </CardTitle>
        <CardDescription>
          You get an email (and a bell alert) when someone voids a payment or an invoice, gives a discount above the
          limit, or closes a shift with cash that doesn&rsquo;t add up. Only you can change these.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Discount limit (% of the bill)"
            description="Bigger discounts need the “Give large discounts” permission (admins by default)."
          >
            <Input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </FormField>
          <FormField label="Cash mismatch alert (৳)" description="Flag a shift close that's short or over by more than this.">
            <Input inputMode="decimal" value={variance} onChange={(e) => setVariance(e.target.value)} />
          </FormField>
        </div>
        <div className="flex justify-end">
          <Button type="button" disabled={!dirty} loading={busy} loadingText="Saving…" onClick={save}>
            Save fraud controls
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
