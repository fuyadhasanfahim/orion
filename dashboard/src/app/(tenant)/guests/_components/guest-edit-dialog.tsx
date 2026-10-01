"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { IdCard, Mail, Phone, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { GUEST_ID_TYPE_LABEL } from "./guest-id";
import type { GuestIdType, GuestProfile } from "./types";

const NONE = "none";

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter the guest's name").max(200),
    phone: z.string().trim().min(1, "Enter a phone number"),
    email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
    nationality: z.string().trim().max(80),
    idType: z.string(),
    idNumber: z.string().trim().max(50),
    dateOfBirth: z.string(),
    address: z.string().trim().max(500),
    notes: z.string().trim().max(2000),
  })
  .refine((v) => (v.idType === NONE) === (v.idNumber === ""), {
    message: "Choose an ID type and enter its number, or leave both empty",
    path: ["idNumber"],
  });
type FormValues = z.infer<typeof schema>;

function toValues(g: GuestProfile): FormValues {
  return {
    name: g.name,
    phone: g.phone,
    email: g.email ?? "",
    nationality: g.nationality ?? "",
    idType: g.idType ?? NONE,
    idNumber: g.idNumber ?? "",
    dateOfBirth: g.dateOfBirth ?? "",
    address: g.address ?? "",
    notes: g.notes ?? "",
  };
}

export function GuestEditDialog({
  guest,
  onOpenChange,
}: {
  /** null = closed. */
  guest: GuestProfile | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  React.useEffect(() => {
    if (guest) reset(toValues(guest));
  }, [guest, reset]);

  async function onSubmit(values: FormValues) {
    if (!guest) return;
    try {
      await api.patch(`/api/guests/${guest.id}`, {
        ...values,
        idType: values.idType === NONE ? null : values.idType,
        idNumber: values.idNumber || null,
        dateOfBirth: values.dateOfBirth || null,
      });
      toast.success("Guest profile saved.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the guest. Please try again.");
    }
  }

  return (
    <Dialog open={guest !== null} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Edit guest profile</DialogTitle>
          <DialogDescription>
            Past reservations keep the name and contact they were booked with.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-5">
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Name" error={errors.name?.message} required>
                <Input prefix={<User />} {...register("name")} />
              </FormField>
              <FormField label="Phone" error={errors.phone?.message} required>
                <Input prefix={<Phone />} {...register("phone")} />
              </FormField>
              <FormField label="Email" error={errors.email?.message} optional>
                <Input type="email" prefix={<Mail />} {...register("email")} />
              </FormField>
              <FormField label="Date of birth" optional>
                <Controller
                  control={control}
                  name="dateOfBirth"
                  render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
                />
              </FormField>
            </section>

            <section className="space-y-3 border-t border-border pt-4">
              <div>
                <p className="text-sm font-medium text-foreground">Identity document</p>
                <p className="text-xs text-muted-foreground">
                  Needed for the guest register — NID for Bangladeshi guests, passport for foreign guests.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField label="Nationality" optional>
                  <Input placeholder="Bangladeshi" {...register("nationality")} />
                </FormField>
                <FormField label="ID type">
                  <Controller
                    control={control}
                    name="idType"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          {field.value === NONE || !field.value ? "None" : GUEST_ID_TYPE_LABEL[field.value as GuestIdType]}
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>None</SelectItem>
                          {Object.entries(GUEST_ID_TYPE_LABEL).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>
                <FormField label="ID number" error={errors.idNumber?.message}>
                  <Input prefix={<IdCard />} {...register("idNumber")} />
                </FormField>
              </div>
              <FormField label="Address" optional>
                <Input placeholder="House, road, area, city" {...register("address")} />
              </FormField>
              <FormField label="Notes" optional>
                <Textarea rows={3} placeholder="Preferences, VIP, allergies…" {...register("notes")} />
              </FormField>
            </section>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
