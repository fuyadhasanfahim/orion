"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { User, Mail, Phone, BedDouble } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { formatBDT } from "@/lib/format-currency";
import { RESERVATIONS_QUERY_KEY, ROOM_OPTIONS_QUERY_KEY } from "./reservations-query";
import type { ReservationListItem, RoomOption } from "./types";

const schema = z
  .object({
    roomId: z.string().min(1, "Select a room"),
    guestName: z.string().trim().min(1, "Enter the guest's name").max(200),
    guestEmail: z.string().trim().min(1, "Enter the guest's email").email("Enter a valid email"),
    guestPhone: z.string().trim().min(1, "Enter the guest's phone number").max(30),
    checkInDate: z.string().min(1, "Select a check-in date"),
    checkOutDate: z.string().min(1, "Select a check-out date"),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((v) => v.checkOutDate > v.checkInDate, {
    message: "Check-out date must be after check-in date",
    path: ["checkOutDate"],
  });

type FormValues = z.infer<typeof schema>;

const EMPTY_VALUES: FormValues = {
  roomId: "",
  guestName: "",
  guestEmail: "",
  guestPhone: "",
  checkInDate: "",
  checkOutDate: "",
  notes: "",
};

export function ReservationFormDialog({
  open,
  onOpenChange,
  reservation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create a new reservation; otherwise editing this one. */
  reservation: ReservationListItem | null;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });
  const roomId = useWatch({ control, name: "roomId" });

  const { data: roomsData, isLoading: roomsLoading } = useQuery({
    queryKey: ROOM_OPTIONS_QUERY_KEY,
    queryFn: () => api.get<{ rooms: RoomOption[] }>("/api/rooms"),
    enabled: open,
  });
  const rooms = roomsData?.rooms ?? [];
  const selectedRoom = rooms.find((r) => r.id === roomId);

  React.useEffect(() => {
    if (!open) return;
    reset(
      reservation
        ? {
            roomId: reservation.roomId,
            guestName: reservation.guestName,
            guestEmail: reservation.guestEmail,
            guestPhone: reservation.guestPhone,
            checkInDate: reservation.checkInDate,
            checkOutDate: reservation.checkOutDate,
            notes: "",
          }
        : EMPTY_VALUES,
    );
  }, [open, reservation, reset]);

  async function onSubmit(values: FormValues) {
    try {
      if (reservation) {
        await api.patch(`/api/reservations/${reservation.id}`, values);
        toast.success("Reservation updated.");
      } else {
        await api.post("/api/reservations", values);
        toast.success("Reservation created.");
      }
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Couldn't save this reservation. Please try again.";
      toast.error(message);
    }
  }

  const noRooms = !roomsLoading && rooms.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="default">
        <DialogHeader>
          <DialogTitle>{reservation ? "Edit reservation" : "New reservation"}</DialogTitle>
          <DialogDescription>
            {reservation
              ? "Update this booking's guest, room, or stay dates."
              : "Book a physical room for a guest's stay."}
          </DialogDescription>
        </DialogHeader>

        {noRooms ? (
          <DialogBody>
            <Alert variant="warning" title="Add a room first">
              You need at least one room in your inventory before you can create a reservation.
            </Alert>
          </DialogBody>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <DialogBody className="space-y-4">
              <FormField label="Guest Name" error={errors.guestName?.message} required>
                <Input placeholder="John Doe" prefix={<User />} {...register("guestName")} />
              </FormField>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Guest Email" error={errors.guestEmail?.message} required>
                  <Input
                    type="email"
                    placeholder="john@example.com"
                    prefix={<Mail />}
                    {...register("guestEmail")}
                  />
                </FormField>
                <FormField label="Guest Phone" error={errors.guestPhone?.message} required>
                  <Input
                    placeholder="+8801XXXXXXXXX"
                    prefix={<Phone />}
                    {...register("guestPhone")}
                  />
                </FormField>
              </div>

              <FormField label="Room" error={errors.roomId?.message} required>
                <Controller
                  control={control}
                  name="roomId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={roomsLoading}>
                      <SelectTrigger loading={roomsLoading}>
                        {selectedRoom
                          ? `${selectedRoom.roomNumber} · ${selectedRoom.roomType.name}`
                          : "Select a room"}
                      </SelectTrigger>
                      <SelectContent>
                        {rooms.map((room) => (
                          <SelectItem key={room.id} value={room.id}>
                            {room.roomNumber} · {room.roomType.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              {selectedRoom && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BedDouble className="size-3.5" />
                  Room {selectedRoom.roomNumber} · {selectedRoom.roomType.name} ·{" "}
                  {formatBDT(selectedRoom.roomType.basePrice)} / night
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Check-in" error={errors.checkInDate?.message} required>
                  <Input type="date" {...register("checkInDate")} />
                </FormField>
                <FormField label="Check-out" error={errors.checkOutDate?.message} required>
                  <Input type="date" {...register("checkOutDate")} />
                </FormField>
              </div>

              <FormField label="Notes" error={errors.notes?.message} optional>
                <Textarea placeholder="Late arrival, extra pillows, etc." rows={3} {...register("notes")} />
              </FormField>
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

        {noRooms && (
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
