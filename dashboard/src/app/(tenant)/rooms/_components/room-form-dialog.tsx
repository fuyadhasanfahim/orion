"use client";

import * as React from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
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
import { ROOMS_QUERY_KEY, ROOM_TYPE_OPTIONS_QUERY_KEY } from "./rooms-query";
import { ROOM_STATUS_LABEL, ROOM_STATUS_TRANSITIONS } from "./room-status";
import type { RoomListItem, RoomStatus } from "./types";

interface RoomTypeOption {
  id: string;
  name: string;
}

const schema = z.object({
  roomTypeId: z.string().min(1, "Select a room type"),
  roomNumber: z.string().trim().min(1, "Enter a room number").max(20),
  floor: z.number().int("Floor must be a whole number").min(-5).max(200),
});

type FormValues = z.infer<typeof schema>;

const EMPTY_VALUES: FormValues = { roomTypeId: "", roomNumber: "", floor: 1 };

export function RoomFormDialog({
  open,
  onOpenChange,
  room,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create a new room; otherwise editing this one. */
  room: RoomListItem | null;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });

  // Tracked separately from the room prop (a snapshot the parent captured
  // when the dialog opened) so a status change takes effect immediately in
  // this dialog's own select — offering the *new* status's valid next
  // transitions — without waiting on the parent to re-render with fresh data.
  const [currentStatus, setCurrentStatus] = React.useState<RoomStatus | null>(null);
  const [statusSaving, setStatusSaving] = React.useState(false);

  // Re-sync currentStatus from the room prop each time the dialog opens
  // (React's "adjust state during render" pattern — same idiom used for
  // resetting search-driven pagination in the Guests table — rather than a
  // setState-in-effect, which would cost an extra render).
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setCurrentStatus(room?.status ?? null);
  }

  async function handleStatusChange(nextStatus: RoomStatus) {
    if (!room) return;
    setStatusSaving(true);
    try {
      await api.patch(`/api/rooms/${room.id}/status`, { status: nextStatus });
      setCurrentStatus(nextStatus);
      toast.success("Room status updated.");
      await queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't update room status. Please try again.";
      toast.error(message);
    } finally {
      setStatusSaving(false);
    }
  }

  const { data: roomTypesData, isLoading: roomTypesLoading } = useQuery({
    queryKey: ROOM_TYPE_OPTIONS_QUERY_KEY,
    queryFn: () => api.get<{ roomTypes: RoomTypeOption[] }>("/api/room-types"),
    enabled: open,
  });
  const roomTypes = roomTypesData?.roomTypes ?? [];

  React.useEffect(() => {
    if (!open) return;
    reset(
      room
        ? { roomTypeId: room.roomTypeId, roomNumber: room.roomNumber, floor: room.floor }
        : EMPTY_VALUES,
    );
  }, [open, room, reset]);

  async function onSubmit(values: FormValues) {
    try {
      if (room) {
        await api.patch(`/api/rooms/${room.id}`, values);
        toast.success("Room updated.");
      } else {
        await api.post("/api/rooms", values);
        toast.success("Room created.");
      }
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't save this room. Please try again.";
      toast.error(message);
    }
  }

  const noRoomTypes = !roomTypesLoading && roomTypes.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{room ? "Edit room" : "Add room"}</DialogTitle>
          <DialogDescription>
            {room ? "Update this room's number, type, or floor." : "Add a physical room to your hotel's inventory."}
          </DialogDescription>
        </DialogHeader>

        {noRoomTypes ? (
          <DialogBody>
            <Alert variant="warning" title="Create a room type first">
              You need at least one room type (e.g. Standard, Deluxe) before you can add rooms.
            </Alert>
          </DialogBody>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <DialogBody className="space-y-4">
              <FormField label="Room Type" error={errors.roomTypeId?.message} required>
                <Controller
                  control={control}
                  name="roomTypeId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={roomTypesLoading}>
                      <SelectTrigger loading={roomTypesLoading}>
                        {roomTypes.find((rt) => rt.id === field.value)?.name || "Select a room type"}
                      </SelectTrigger>
                      <SelectContent>
                        {roomTypes.map((roomType) => (
                          <SelectItem key={roomType.id} value={roomType.id}>
                            {roomType.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField label="Room Number" error={errors.roomNumber?.message} required>
                <Input placeholder="101" prefix={<DoorOpen />} {...register("roomNumber")} />
              </FormField>
              <FormField label="Floor" error={errors.floor?.message} required>
                <Input
                  type="number"
                  placeholder="1"
                  prefix={<Layers />}
                  {...register("floor", { valueAsNumber: true })}
                />
              </FormField>

              {room && currentStatus && (
                <FormField label="Housekeeping Status">
                  <Select
                    value={currentStatus}
                    onValueChange={(value) => handleStatusChange(value as RoomStatus)}
                    disabled={statusSaving}
                  >
                    <SelectTrigger loading={statusSaving}>
                      {ROOM_STATUS_LABEL[currentStatus]}
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={currentStatus} disabled>
                        {ROOM_STATUS_LABEL[currentStatus]} (current)
                      </SelectItem>
                      {ROOM_STATUS_TRANSITIONS[currentStatus].map((status) => (
                        <SelectItem key={status} value={status}>
                          {ROOM_STATUS_LABEL[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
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
        )}

        {noRoomTypes && (
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button asChild>
              <Link href="/room-types" onClick={() => onOpenChange(false)}>
                Go to Room Types
              </Link>
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
