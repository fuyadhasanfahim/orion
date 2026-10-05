"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";

interface PlatformSettings {
  trialDays: number;
  graceDays: number;
  reminderDays: number;
  starterPrice: string;
  professionalPrice: string;
  enterprisePrice: string;
  bkashNumber: string | null;
  bkashAccountType: "Personal" | "Agent" | "Merchant";
  paymentInstructions: string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  announcement: string | null;
  allowSelfSignup: boolean;
  updatedAt: string;
  plans: { plan: string; label: string; maxRooms: number | null; maxStaff: number | null; highlights: string[] }[];
}

const QUERY_KEY = ["platform", "settings"] as const;
const days = (max: number) => z.coerce.number<string>().int("Whole days").min(0).max(max, `At most ${max}`);
const price = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, "A price like 1500");

const schema = z.object({
  trialDays: days(90),
  graceDays: days(30),
  reminderDays: days(30),
  starterPrice: price,
  professionalPrice: price,
  enterprisePrice: price,
  bkashNumber: z.union([z.literal(""), z.string().trim().regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Like 01712345678")]),
  bkashAccountType: z.enum(["Personal", "Agent", "Merchant"]),
  paymentInstructions: z.string().max(1000),
  supportPhone: z.string().max(30),
  supportEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  announcement: z.string().max(300),
  allowSelfSignup: z.boolean(),
});
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

function toForm(s: PlatformSettings): FormInput {
  return {
    trialDays: String(s.trialDays),
    graceDays: String(s.graceDays),
    reminderDays: String(s.reminderDays),
    starterPrice: String(Number(s.starterPrice)),
    professionalPrice: String(Number(s.professionalPrice)),
    enterprisePrice: String(Number(s.enterprisePrice)),
    bkashNumber: s.bkashNumber ?? "",
    bkashAccountType: s.bkashAccountType,
    paymentInstructions: s.paymentInstructions ?? "",
    supportPhone: s.supportPhone ?? "",
    supportEmail: s.supportEmail ?? "",
    announcement: s.announcement ?? "",
    allowSelfSignup: s.allowSelfSignup,
  };
}

// Business rules hotels live under, editable without a deploy: trial and
// grace lengths, plan prices, where subscription money goes, and notices.
export function PlatformSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.get<PlatformSettings>("/api/platform/settings"),
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({ resolver: zodResolver(schema) });

  React.useEffect(() => {
    if (data) reset(toForm(data));
  }, [data, reset]);

  async function onSubmit(values: FormValues) {
    try {
      const saved = await api.patch<PlatformSettings>("/api/platform/settings", values);
      queryClient.setQueryData(QUERY_KEY, saved);
      reset(toForm(saved));
      toast.success("Platform settings saved.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the settings.");
    }
  }

  if (isLoading) return <Skeleton className="h-[36rem] w-full" />;
  if (isError || !data) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load platform settings."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Platform settings</h1>
        <p className="text-sm text-muted-foreground">
          Rules every hotel lives under. Changes apply within a minute, no deploy needed.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Trial &amp; renewals</CardTitle>
            <CardDescription>
              New hotels start on a free trial. When a period ends, hotels keep full access for the grace period, then
              Orion becomes read-only for them.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Free trial (days)" error={errors.trialDays?.message}>
              <Input inputMode="numeric" {...register("trialDays")} />
            </FormField>
            <FormField label="Grace period (days)" error={errors.graceDays?.message}>
              <Input inputMode="numeric" {...register("graceDays")} />
            </FormField>
            <FormField label="Remind before (days)" error={errors.reminderDays?.message}>
              <Input inputMode="numeric" {...register("reminderDays")} />
            </FormField>
            <label className="flex items-center justify-between gap-3 text-sm sm:col-span-3">
              <span>
                <span className="font-medium text-foreground">Self-serve sign-up</span>
                <span className="block text-xs text-muted-foreground">
                  Anyone can create an account and start a trial hotel. Off = hotels by invitation only.
                </span>
              </span>
              <Controller
                control={control}
                name="allowSelfSignup"
                render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
              />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Plan prices (৳ / month)</CardTitle>
            <CardDescription>
              What hotels see on their Subscription page. A year up front is billed as ten months. Existing hotels keep
              their fee until they renew.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Starter" error={errors.starterPrice?.message}>
                <Input inputMode="decimal" {...register("starterPrice")} />
              </FormField>
              <FormField label="Professional" error={errors.professionalPrice?.message}>
                <Input inputMode="decimal" {...register("professionalPrice")} />
              </FormField>
              <FormField label="Enterprise" error={errors.enterprisePrice?.message}>
                <Input inputMode="decimal" {...register("enterprisePrice")} />
              </FormField>
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {data.plans.map((p) => (
                <li key={p.plan}>
                  <span className="font-medium text-foreground">{p.label}:</span>{" "}
                  {p.maxRooms === null ? "unlimited rooms" : `${p.maxRooms} rooms`},{" "}
                  {p.maxStaff === null ? "unlimited staff" : `${p.maxStaff} staff`}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>bKash payments</CardTitle>
            <CardDescription>
              Hotels send their fee here and submit the TrxID; you approve it under Subscriptions. (Manual until the
              bKash merchant gateway is connected.)
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="bKash number" error={errors.bkashNumber?.message}>
              <Input inputMode="tel" placeholder="01XXXXXXXXX" {...register("bkashNumber")} />
            </FormField>
            <FormField label="Account type" description="Decides what hotels tap in the bKash app.">
              <Controller
                control={control}
                name="bkashAccountType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>{field.value}</SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Personal">Personal (Send Money)</SelectItem>
                      <SelectItem value="Agent">Agent (Cash Out)</SelectItem>
                      <SelectItem value="Merchant">Merchant (Payment)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Extra instructions" optional error={errors.paymentInstructions?.message}>
                <Textarea rows={3} placeholder="Write your hotel name in the reference." {...register("paymentInstructions")} />
              </FormField>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Support &amp; announcements</CardTitle>
            <CardDescription>Shown to hotels on their Subscription page and as a banner.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Support phone" optional error={errors.supportPhone?.message}>
              <Input inputMode="tel" {...register("supportPhone")} />
            </FormField>
            <FormField label="Support email" optional error={errors.supportEmail?.message}>
              <Input type="email" {...register("supportEmail")} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField
                label="Announcement banner"
                optional
                description="Shown at the top of every hotel's dashboard while set — e.g. planned maintenance."
                error={errors.announcement?.message}
              >
                <Textarea rows={2} maxLength={300} {...register("announcement")} />
              </FormField>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Last changed {new Date(data.updatedAt).toLocaleString()}</p>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" disabled={!isDirty || isSubmitting} onClick={() => reset(toForm(data))}>
            Discard
          </Button>
          <Button type="submit" disabled={!isDirty} loading={isSubmitting} loadingText="Saving…">
            Save changes
          </Button>
        </div>
      </div>
    </form>
  );
}
