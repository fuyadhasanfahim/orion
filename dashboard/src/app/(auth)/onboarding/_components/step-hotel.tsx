"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ImageUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { TEAM_SIZES } from "@/lib/onboarding-data";

export const hotelSchema = z.object({
  teamSize: z.string().min(1, "Select a team size"),
  description: z.string().max(280, "Keep it under 280 characters").optional(),
});

export type HotelValues = z.infer<typeof hotelSchema>;

export function StepHotel({
  defaultValues,
  onNext,
  onBack,
}: {
  defaultValues: HotelValues;
  onNext: (values: HotelValues) => void;
  onBack: () => void;
}) {
  const {
    handleSubmit,
    register,
    control,
    formState: { errors },
  } = useForm<HotelValues>({
    resolver: zodResolver(hotelSchema),
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-5" noValidate>
      <FormField label="Team size" error={errors.teamSize?.message} required>
        <Controller
          control={control}
          name="teamSize"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger>{field.value || "Select team size"}</SelectTrigger>
              <SelectContent>
                {TEAM_SIZES.map((size) => (
                  <SelectItem key={size} value={size}>
                    {size} employees
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1 text-sm font-medium text-foreground">
          Logo <span className="text-xs font-normal text-muted-foreground">(optional)</span>
        </p>
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface-muted py-6 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ImageUp className="size-4" />
          Upload logo
        </button>
        <p className="text-xs text-muted-foreground">Mock upload — no file is actually stored.</p>
      </div>

      <FormField
        label="About this hotel"
        optional
        error={errors.description?.message}
        description="A short internal description — guests won't see this."
      >
        <Textarea placeholder="A boutique hotel in the heart of the city…" {...register("description")} />
      </FormField>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" fullWidth>
          Continue
        </Button>
      </div>
    </form>
  );
}
