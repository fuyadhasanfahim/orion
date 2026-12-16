"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Layers, Plus } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { FormField } from "@orion/ui/form-field";
import { Combobox } from "@orion/ui/combobox";
import { Alert } from "@orion/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { ROOMS_QUERY_KEY } from "./rooms-query";
import type { RoomListItem } from "./types";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { ROOM_TYPES_QUERY_KEY } from "../../room-types/_components/room-types-query";
import type { RoomTypeListItem } from "../../room-types/_components/types";
import {
  EMPTY_ROOM_TYPE,
  RoomTypeFields,
  roomTypeSchema,
  type RoomTypeFormValues,
} from "../../room-types/_components/room-type-fields";

const schema = z.object({
  roomTypeId: z.string().min(1, "Select a room type"),
  roomNumber: z.string().trim().min(1, "Enter a room number").max(20),
  floor: z.number().int("Floor must be a whole number").min(-5).max(200),
});

type FormValues = z.infer<typeof schema>;
type RoomTypeOptions = { roomTypes: RoomTypeListItem[] };

const EMPTY_VALUES: FormValues = { roomTypeId: "", roomNumber: "", floor: 1 };

export function RoomFormDialog({
  open,
  onOpenChange,
  room,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomListItem | null;
}) {
  const queryClient = useQueryClient();
  const [creatingType, setCreatingType] = React.useState(false);
  const [createdType, setCreatedType] = React.useState<RoomTypeListItem | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });
  const {
    register: registerType,
    handleSubmit: handleTypeSubmit,
    reset: resetType,
    setError: setTypeError,
    formState: { errors: typeErrors, isSubmitting: savingType },
  } = useForm<RoomTypeFormValues>({ resolver: zodResolver(roomTypeSchema), defaultValues: EMPTY_ROOM_TYPE });

  const roomTypesQuery = useQuery({
    queryKey: ROOM_TYPES_QUERY_KEY,
    queryFn: () => api.get<RoomTypeOptions>("/api/room-types"),
    enabled: open,
  });
  const roomTypes = roomTypesQuery.data?.roomTypes ?? [];
  const fallback = createdType ?? room?.roomType;
  const options = fallback && !roomTypes.some((type) => type.id === fallback.id)
    ? [...roomTypes, fallback]
    : roomTypes;
  const firstType = roomTypesQuery.isSuccess && options.length === 0;
  const showTypeEditor = creatingType || firstType;
  const busy = isSubmitting || savingType;

  React.useEffect(() => {
    if (!open) return;
    reset(room ? { roomTypeId: room.roomTypeId, roomNumber: room.roomNumber, floor: room.floor } : EMPTY_VALUES);
    resetType(EMPTY_ROOM_TYPE);
  }, [open, room, reset, resetType]);

  function close() {
    setCreatingType(false);
    setCreatedType(null);
    onOpenChange(false);
  }

  async function createType(values: RoomTypeFormValues) {
    try {
      const saved = await api.post<RoomTypeListItem>("/api/room-types", values);
      await queryClient.cancelQueries({ queryKey: ROOM_TYPES_QUERY_KEY, exact: true });
      queryClient.setQueryData<RoomTypeOptions>(ROOM_TYPES_QUERY_KEY, (previous) => ({
        roomTypes: [...(previous?.roomTypes ?? []).filter((type) => type.id !== saved.id), saved],
      }));
      setCreatedType(saved);
      setValue("roomTypeId", saved.id, { shouldDirty: true, shouldValidate: true });
      setCreatingType(false);
      resetType(EMPTY_ROOM_TYPE);
      void queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY });
      toast.success(`${saved.name} created and selected.`);
    } catch (err) {
      setTypeError("root", {
        message: err instanceof ApiError ? err.message : "Couldn't create the room type. Try again.",
      });
    }
  }

  async function saveRoom(values: FormValues) {
    try {
      if (room) {
        await api.patch(`/api/rooms/${room.id}`, values);
        toast.success("Room updated.");
      } else {
        await api.post("/api/rooms", values);
        toast.success("Room created.");
      }
      close();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      setError("root", {
        message: err instanceof ApiError ? err.message : "Couldn't save this room. Try again.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && close()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{room ? "Edit room" : "Add room"}</DialogTitle>
          <DialogDescription>{room ? "Update this room’s number, floor, or type." : "Enter the room number, floor, and type."}</DialogDescription>
        </DialogHeader>

        <form onSubmit={showTypeEditor ? handleTypeSubmit(createType) : handleSubmit(saveRoom)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label="Room Number" error={errors.roomNumber?.message} required>
              <Input placeholder="101" prefix={<DoorOpen />} {...register("roomNumber")} disabled={busy} />
            </FormField>
            <FormField label="Floor" error={errors.floor?.message} required>
              <Input type="number" prefix={<Layers />} {...register("floor", { valueAsNumber: true })} disabled={busy} />
            </FormField>

            {showTypeEditor ? (
              <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
                <legend className="px-1 text-sm font-medium">New room type</legend>
                <RoomTypeFields register={registerType} errors={typeErrors} showDescription={false} />
                {typeErrors.root?.message && <Alert variant="destructive">{typeErrors.root.message}</Alert>}
                {!firstType && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => {
                    resetType(EMPTY_ROOM_TYPE);
                    setCreatingType(false);
                  }}>
                    Use an existing type
                  </Button>
                )}
              </fieldset>
            ) : (
              <>
                <Controller
                  control={control}
                  name="roomTypeId"
                  render={({ field, fieldState }) => (
                    <FormField label="Room Type" error={fieldState.error?.message} required>
                      <Combobox
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value}
                        onChange={(value) => field.onChange(value ?? "")}
                        options={options.map((type) => ({ value: type.id, label: type.name }))}
                        placeholder="Select a room type"
                        searchPlaceholder="Search room types…"
                        clearable={false}
                        loading={roomTypesQuery.isLoading}
                        disabled={busy || !options.length}
                        modal
                      />
                    </FormField>
                  )}
                />
                {roomTypesQuery.isError && !roomTypesQuery.data && (
                  <Alert variant="destructive">
                    Couldn&rsquo;t load room types.{" "}
                    <button type="button" className="font-medium underline" onClick={() => roomTypesQuery.refetch()}>Retry</button>
                  </Alert>
                )}
                <Button type="button" size="sm" variant="outline" icon={<Plus />} onClick={() => setCreatingType(true)} disabled={busy || roomTypesQuery.isLoading}>
                  New room type
                </Button>
                {errors.root?.message && <Alert variant="destructive">{errors.root.message}</Alert>}
              </>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
            <Button
              type="submit"
              disabled={!showTypeEditor && options.length === 0}
              loading={busy}
              loadingText={savingType ? "Creating…" : "Saving…"}
            >
              {showTypeEditor ? "Create & select" : "Save room"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
