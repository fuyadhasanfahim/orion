"use client";

import { Layers } from "lucide-react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@orion/ui/form-field";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";

export const roomTypeSchema = z.object({
  name: z.string().trim().min(1, "Enter a room type name").max(100),
  description: z.string().trim().max(1000).optional(),
  capacity: z.number().int("Capacity must be a whole number").min(1).max(50),
  basePrice: z
    .string()
    .trim()
    .min(1, "Enter a base price")
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a non-negative amount, e.g. 6500 or 6500.50")
    .refine((value) => Number(value) <= 1_000_000, "Base price must be at most ৳1,000,000"),
});

export type RoomTypeFormValues = z.infer<typeof roomTypeSchema>;

export const EMPTY_ROOM_TYPE: RoomTypeFormValues = { name: "", description: "", capacity: 2, basePrice: "" };

export function RoomTypeFields({
  register,
  errors,
  showDescription = true,
}: {
  register: UseFormRegister<RoomTypeFormValues>;
  errors: FieldErrors<RoomTypeFormValues>;
  showDescription?: boolean;
}) {
  return (
    <>
      <FormField label="Name" error={errors.name?.message} required>
        <Input placeholder="Deluxe" prefix={<Layers />} {...register("name")} />
      </FormField>
      {showDescription && (
        <FormField label="Description" optional error={errors.description?.message}>
          <Textarea placeholder="King bed with city view" {...register("description")} />
        </FormField>
      )}
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Capacity" error={errors.capacity?.message} required>
          <Input type="number" min={1} max={50} {...register("capacity", { valueAsNumber: true })} />
        </FormField>
        <FormField label="Base price (৳)" error={errors.basePrice?.message} required>
          <Input inputMode="decimal" placeholder="6500" {...register("basePrice")} />
        </FormField>
      </div>
    </>
  );
}
