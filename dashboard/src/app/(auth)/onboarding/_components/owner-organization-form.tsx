"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Combobox } from "@/components/ui/combobox";
import { Alert } from "@/components/ui/alert";
import { BANGLADESH_CITIES, MARKET_COUNTRY } from "@/lib/onboarding-data";
import { organizationSchema, type OrganizationValues } from "./step-organization";
import { markOnboardingComplete } from "@/lib/onboarding-status";
import { api, ApiError } from "@/lib/api";

const CITY_OPTIONS = BANGLADESH_CITIES.map((city) => ({ value: city, label: city }));

export function OwnerOrganizationForm({ token }: { token: string }) {
  const router = useRouter();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: { name: "", city: "", address: "" },
  });

  async function onSubmit(values: OrganizationValues) {
    setSubmitError(null);
    try {
      await api.post("/api/platform/organizations", { token, ...values });
      markOnboardingComplete();
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Couldn't finish setting up your hotel. Please try again.",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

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

      <Button type="submit" fullWidth loading={isSubmitting} loadingText="Setting up your hotel…">
        Create hotel
      </Button>
    </form>
  );
}
