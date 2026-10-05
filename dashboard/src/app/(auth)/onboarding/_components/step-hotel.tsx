"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Combobox } from "@/components/ui/combobox";
import { Alert } from "@/components/ui/alert";
import { BANGLADESH_CITIES, MARKET_COUNTRY } from "@/lib/onboarding-data";
import { api, ApiError } from "@/lib/api";

const CITY_OPTIONS = BANGLADESH_CITIES.map((city) => ({ value: city, label: city }));

const hotelSchema = z.object({
  name: z.string().trim().min(2, "Enter your hotel's name").max(120),
  city: z.string().min(1, "Select a city"),
  address: z.string().trim().min(4, "Enter the address").max(300),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+?88)?01[3-9]\d{8}$/, "A Bangladeshi mobile number like 01712345678"),
});
type HotelValues = z.infer<typeof hotelSchema>;

/**
 * Creates the hotel. An invited owner (`token`) goes through the invitation
 * endpoint; someone who signed up on their own starts a free trial.
 */
export function StepHotel({ token, onCreated }: { token?: string; onCreated: (name: string) => void }) {
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<HotelValues>({
    resolver: zodResolver(hotelSchema),
    defaultValues: { name: "", city: "", address: "", phone: "" },
  });

  async function onSubmit(values: HotelValues) {
    setSubmitError(null);
    try {
      await api.post(token ? "/api/platform/organizations" : "/api/onboarding/hotel", token ? { token, ...values } : values);
      onCreated(values.name);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Couldn't create your hotel. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <FormField label="Hotel name" error={errors.name?.message} required>
        <Input placeholder="Hotel Sea Pearl" autoFocus {...register("name")} />
      </FormField>

      <div className="grid grid-cols-2 gap-4">
        <FormField label="Country" description="Orion serves Bangladesh.">
          <Input value={MARKET_COUNTRY} disabled />
        </FormField>
        <FormField label="City" error={errors.city?.message} required>
          <Controller
            control={control}
            name="city"
            render={({ field }) => (
              <Combobox
                options={CITY_OPTIONS}
                value={field.value}
                onChange={(value) => field.onChange(value ?? "")}
                placeholder="Select a city…"
                searchPlaceholder="Search cities…"
                invalid={Boolean(errors.city)}
                clearable={false}
              />
            )}
          />
        </FormField>
      </div>

      <FormField label="Address" error={errors.address?.message} required>
        <Input placeholder="Plot 5, Kolatoli Road" {...register("address")} />
      </FormField>

      <FormField
        label="Hotel phone"
        error={errors.phone?.message}
        required
        description="Printed on invoices; Orion's renewal reminders go here by SMS."
      >
        <Input inputMode="tel" placeholder="01712345678" {...register("phone")} />
      </FormField>

      <Button type="submit" fullWidth loading={isSubmitting} loadingText="Creating your hotel…">
        {token ? "Create hotel" : "Create hotel and start free trial"}
      </Button>
    </form>
  );
}
