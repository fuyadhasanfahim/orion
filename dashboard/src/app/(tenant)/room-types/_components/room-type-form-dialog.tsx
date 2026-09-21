"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { ROOM_TYPES_QUERY_KEY } from "./room-types-query";
import type { RoomTypeListItem } from "./types";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a room type name").max(100),
  description: z.string().trim().max(1000).optional(),
  capacity: z.number().int("Capacity must be a whole number").positive("Capacity must be at least 1").max(50),
  basePrice: z
    .string()
    .trim()
    .min(1, "Enter a base price")
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a non-negative amount, e.g. 6500 or 6500.50"),
});

type FormValues = z.infer<typeof schema>;

const EMPTY_VALUES: FormValues = { name: "", description: "", capacity: 2, basePrice: "" };

export function RoomTypeFormDialog({
  open,
  onOpenChange,
  roomType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create a new room type; otherwise editing this one. */
  roomType: RoomTypeListItem | null;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });

  React.useEffect(() => {
    if (!open) return;
    reset(
      roomType
        ? {
            name: roomType.name,
            description: roomType.description ?? "",
            capacity: roomType.capacity,
            basePrice: roomType.basePrice,
          }
        : EMPTY_VALUES,
    );
  }, [open, roomType, reset]);

  async function onSubmit(values: FormValues) {
    try {
      if (roomType) {
        await api.patch(`/api/room-types/${roomType.id}`, values);
        toast.success("Room type updated.");
      } else {
        await api.post("/api/room-types", values);
        toast.success("Room type created.");
      }
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't save the room type. Please try again.";
      toast.error(message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{roomType ? "Edit room type" : "Add room type"}</DialogTitle>
          <DialogDescription>
            {roomType
              ? "Update this room category's details and pricing."
              : "Define a room category your hotel offers, e.g. Standard, Deluxe, Suite."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label="Name" error={errors.name?.message} required>
              <Input placeholder="Deluxe" prefix={<Layers />} {...register("name")} />
            </FormField>
            <FormField label="Description" optional error={errors.description?.message}>
              <Textarea placeholder="King bed with city view" {...register("description")} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Capacity" error={errors.capacity?.message} required>
                <Input
                  type="number"
                  min={1}
                  placeholder="2"
                  {...register("capacity", { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Base price (৳)" error={errors.basePrice?.message} required>
                <Input inputMode="decimal" placeholder="6500" {...register("basePrice")} />
              </FormField>
            </div>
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
