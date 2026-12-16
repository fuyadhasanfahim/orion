"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@orion/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { ROOM_TYPES_QUERY_KEY } from "./room-types-query";
import { ROOMS_QUERY_KEY } from "../../rooms/_components/rooms-query";
import type { RoomTypeListItem } from "./types";
import { EMPTY_ROOM_TYPE, RoomTypeFields, roomTypeSchema, type RoomTypeFormValues } from "./room-type-fields";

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
  } = useForm<RoomTypeFormValues>({ resolver: zodResolver(roomTypeSchema), defaultValues: EMPTY_ROOM_TYPE });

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
        : EMPTY_ROOM_TYPE,
    );
  }, [open, roomType, reset]);

  async function onSubmit(values: RoomTypeFormValues) {
    try {
      if (roomType) {
        await api.patch(`/api/room-types/${roomType.id}`, values);
        toast.success("Room type updated.");
      } else {
        await api.post("/api/room-types", values);
        toast.success("Room type created.");
      }
      onOpenChange(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
      ]);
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
            <RoomTypeFields register={register} errors={errors} />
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
