"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { DistrictCombobox } from "@/components/district-combobox";
import { TimePicker } from "@orion/ui/time-picker";
import { Switch } from "@orion/ui/switch";
import { FormField } from "@orion/ui/form-field";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { can, isOwner } from "@/lib/tenant/access";
import { FraudControlsCard } from "./fraud-controls-card";
import type { TenantContext } from "@/lib/tenant/context";

interface HotelSettings {
  name: string;
  city: string;
  address: string;
  phone: string | null;
  email: string | null;
  vatRegistrationNo: string | null;
  vatRate: string;
  serviceChargeRate: string;
  checkInTime: string;
  checkOutTime: string;
  notifyGuestEmail: boolean;
  notifyGuestSms: boolean;
  maxDiscountPercent: string;
  cashVarianceThreshold: string;
  smsAvailable: boolean;
}

const percent = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Use a number like 15 or 7.5")
  .refine((v) => Number(v) <= 100, "Must be between 0 and 100");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");

const schema = z.object({
  name: z.string().trim().min(1, "Enter the hotel name").max(200),
  city: z.string().trim().min(1, "Select a district").max(100),
  address: z.string().trim().min(1, "Enter the address").max(500),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  vatRegistrationNo: z.string().trim().max(50),
  vatRate: percent,
  serviceChargeRate: percent,
  checkInTime: time,
  checkOutTime: time,
  notifyGuestEmail: z.boolean(),
  notifyGuestSms: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

// Extra keys (smsAvailable, fraud controls) are stripped by the zod resolver
// on submit, so the main form never sends the owner-only fields.
function toFormValues(s: HotelSettings): FormValues {
  return {
    ...s,
    phone: s.phone ?? "",
    email: s.email ?? "",
    vatRegistrationNo: s.vatRegistrationNo ?? "",
    // "15.00" → "15" reads better in an input.
    vatRate: String(Number(s.vatRate)),
    serviceChargeRate: String(Number(s.serviceChargeRate)),
  };
}

export function HotelSettingsForm({ access, organizationId }: {
  access: TenantContext["access"];
  organizationId?: string;
}) {
  const queryKey = ["settings", "hotel", organizationId] as const;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<HotelSettings>("/api/settings/hotel"),
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !data) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load settings."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  return <HotelProfileEditor access={access} data={data} queryKey={queryKey} />;
}

function HotelProfileEditor({ access, data, queryKey }: {
  access: TenantContext["access"];
  data: HotelSettings;
  queryKey: readonly unknown[];
}) {
  const queryClient = useQueryClient();
  const canEdit = can(access, "settings.manage");
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(data),
  });

  async function onSubmit(values: FormValues) {
    try {
      const saved = await api.patch<HotelSettings>("/api/settings/hotel", values);
      queryClient.setQueryData(queryKey, saved);
      reset(toFormValues(saved));
      toast.success("Settings saved.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save settings. Please try again.");
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        {!canEdit && (
          <Alert variant="info" title="View only">
            Only the owner or an admin can change hotel settings.
          </Alert>
        )}

        {/* Two columns on wide screens: the profile on the left, the money and
            front-desk settings stacked on the right. */}
        <fieldset disabled={!canEdit} className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="xl:row-span-2">
            <CardHeader>
              <CardTitle>Hotel profile</CardTitle>
              <CardDescription>Printed at the top of every invoice.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Hotel name" error={errors.name?.message} required>
                <Input {...register("name")} />
              </FormField>
              <Controller
                control={control}
                name="city"
                render={({ field }) => (
                  <FormField label="District" error={errors.city?.message} required>
                    <DistrictCombobox {...field} onChange={(value) => field.onChange(value ?? "")} disabled={!canEdit} />
                  </FormField>
                )}
              />
              <div className="sm:col-span-2">
                <FormField label="Address" error={errors.address?.message} required>
                  <Input {...register("address")} />
                </FormField>
              </div>
              <FormField label="Phone" error={errors.phone?.message} optional>
                <Input placeholder="+8801…" {...register("phone")} />
              </FormField>
              <FormField label="Email" error={errors.email?.message} optional>
                <Input type="email" placeholder="frontdesk@hotel.com" {...register("email")} />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Taxes &amp; charges</CardTitle>
              <CardDescription>
                Service charge is added to the subtotal; VAT is charged on subtotal + service charge. Changes apply to
                folios not yet invoiced — issued invoices keep their rates.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="VAT (%)" error={errors.vatRate?.message} required>
                <Input inputMode="decimal" placeholder="15" {...register("vatRate")} />
              </FormField>
              <FormField label="Service charge (%)" error={errors.serviceChargeRate?.message} required>
                <Input inputMode="decimal" placeholder="10" {...register("serviceChargeRate")} />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="BIN (VAT registration)" error={errors.vatRegistrationNo?.message} optional>
                  <Input placeholder="000000000-0000" {...register("vatRegistrationNo")} />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Front desk</CardTitle>
              <CardDescription>Your standard check-in and check-out times.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Check-in time" error={errors.checkInTime?.message} required>
                <Controller
                  control={control}
                  name="checkInTime"
                  render={({ field }) => <TimePicker value={field.value} onChange={field.onChange} disabled={!canEdit} />}
                />
              </FormField>
              <FormField label="Check-out time" error={errors.checkOutTime?.message} required>
                <Controller
                  control={control}
                  name="checkOutTime"
                  render={({ field }) => <TimePicker value={field.value} onChange={field.onChange} disabled={!canEdit} />}
                />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guest notifications</CardTitle>
              <CardDescription>
                Sent when a booking is confirmed (and from &ldquo;Send confirmation&rdquo; on a reservation).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(
                [
                  ["notifyGuestEmail", "Email", "To guests who gave an email address."],
                  [
                    "notifyGuestSms",
                    "SMS",
                    data.smsAvailable
                      ? "To the guest's phone, through the server's SMS gateway."
                      : "No SMS gateway is set up on the server yet (SMS_API_URL / SMS_API_KEY) — messages will be skipped.",
                  ],
                ] as const
              ).map(([name, label, hint]) => (
                <label key={name} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </span>
                  <Controller
                    control={control}
                    name={name}
                    render={({ field }) => (
                      <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!canEdit} />
                    )}
                  />
                </label>
              ))}
            </CardContent>
          </Card>
        </fieldset>

        {canEdit && (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={!isDirty || isSubmitting}
              onClick={() => reset(toFormValues(data))}
            >
              Discard
            </Button>
            <Button type="submit" disabled={!isDirty} loading={isSubmitting} loadingText="Saving…">
              Save changes
            </Button>
          </div>
        )}
      </form>
      {isOwner(access) && (
        <FraudControlsCard
          key={`${data.maxDiscountPercent}:${data.cashVarianceThreshold}`}
          maxDiscountPercent={data.maxDiscountPercent}
          cashVarianceThreshold={data.cashVarianceThreshold}
          queryKey={queryKey}
        />
      )}
    </div>
  );
}
