"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Combobox } from "@/components/ui/combobox";
import { BANGLADESH_CITIES, MARKET_COUNTRY } from "@/lib/onboarding-data";

const CITY_OPTIONS = BANGLADESH_CITIES.map((city) => ({ value: city, label: city }));

export const organizationSchema = z.object({
  name: z.string().min(2, "Enter your hotel or organization name"),
  city: z.string().min(1, "Select a city"),
  address: z.string().min(4, "Enter an address"),
});

export type OrganizationValues = z.infer<typeof organizationSchema>;

export function StepOrganization({
  defaultValues,
  onNext,
}: {
  defaultValues: OrganizationValues;
  onNext: (values: OrganizationValues) => void;
}) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-5" noValidate>
      <FormField label="Hotel / organization name" error={errors.name?.message} required>
        <Input placeholder="The Aurelia Hotel" {...register("name")} />
      </FormField>

      <div className="grid grid-cols-2 gap-4">
        <FormField label="Country" description="Orion currently serves Bangladesh only.">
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
        <Input placeholder="1 Aurelia Plaza" {...register("address")} />
      </FormField>

      <Button type="submit" fullWidth>
        Continue
      </Button>
    </form>
  );
}
