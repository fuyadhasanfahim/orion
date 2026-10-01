"use client";

import * as React from "react";
import { addDays } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker, parseDateValue, toDateValue } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";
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
import { formatCalendarDate, todayBusinessDate } from "@/lib/format-date";
import { RESERVATIONS_QUERY_KEY } from "@/app/(tenant)/reservations/_components/reservations-query";
import { ROOMS_QUERY_KEY, roomBlocksQueryKey } from "./rooms-query";
import type { RoomBlock, RoomListItem } from "./types";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";

// endDate is exclusive on the API (same as a reservation's check-out), so the
// form asks "available again on" rather than a "last day" that would be off
// by one in the user's head.
const schema = z
  .object({
    startDate: z.string().min(1, "Select a start date"),
    endDate: z.string().min(1, "Select when the room is available again"),
    reason: z.string().trim().min(1, "Enter a reason").max(200),
  })
  .refine((v) => v.endDate > v.startDate, {
    message: "Must be after the start date",
    path: ["endDate"],
  });

type FormValues = z.infer<typeof schema>;

const EMPTY_VALUES: FormValues = { startDate: "", endDate: "", reason: "" };

/**
 * Scheduled maintenance for one room: lists current/upcoming blocks and, for
 * inventory managers, adds or removes them. The server refuses a block over
 * existing bookings (naming them), so the error toast is the guidance.
 */
export function RoomBlocksDialog({
  room,
  canEdit,
  onOpenChange,
}: {
  /** null = closed. */
  room: RoomListItem | null;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const open = room !== null;
  const [removingId, setRemovingId] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });

  const startDate = useWatch({ control, name: "startDate" });
  const minEndDate = React.useMemo(() => {
    const parsed = parseDateValue(startDate || undefined);
    return parsed ? toDateValue(addDays(parsed, 1)) : undefined;
  }, [startDate]);

  React.useEffect(() => {
    if (open) reset(EMPTY_VALUES);
  }, [open, reset]);

  const { data, isLoading } = useQuery({
    queryKey: roomBlocksQueryKey(room?.id ?? ""),
    queryFn: () => api.get<{ blocks: RoomBlock[] }>(`/api/rooms/${room!.id}/blocks`),
    enabled: open,
  });
  const blocks = data?.blocks ?? [];

  async function refresh() {
    if (!room) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: roomBlocksQueryKey(room.id) }),
      queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      // Reservation errors/availability depend on blocks too.
      queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
    ]);
  }

  async function onSubmit(values: FormValues) {
    if (!room) return;
    try {
      await api.post(`/api/rooms/${room.id}/blocks`, values);
      toast.success("Maintenance scheduled.");
      reset(EMPTY_VALUES);
      await refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't schedule maintenance. Please try again.";
      toast.error(message);
    }
  }

  async function handleRemove(block: RoomBlock) {
    if (!room) return;
    setRemovingId(block.id);
    try {
      await api.delete(`/api/rooms/${room.id}/blocks/${block.id}`);
      toast.success("Maintenance removed.");
      await refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't remove this block. Please try again.";
      toast.error(message);
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Maintenance · Room {room?.roomNumber}</DialogTitle>
          <DialogDescription>
            The room can&rsquo;t be booked while a maintenance block is in effect.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <section className="space-y-2">
            <h3 className="text-sm font-medium text-foreground">Scheduled</h3>
            {isLoading ? (
              <Skeleton className="h-12 w-full" />
            ) : blocks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No current or upcoming maintenance.</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {blocks.map((block) => (
                  <li key={block.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{block.reason}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatCalendarDate(block.startDate)} → available {formatCalendarDate(block.endDate)}
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 />}
                        loading={removingId === block.id}
                        disabled={removingId !== null}
                        onClick={() => handleRemove(block)}
                        aria-label={`Remove maintenance: ${block.reason}`}
                      >
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canEdit && (
            <form id="room-block-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <h3 className="text-sm font-medium text-foreground">Schedule maintenance</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Blocked from" error={errors.startDate?.message} required>
                  <Controller
                    control={control}
                    name="startDate"
                    render={({ field }) => (
                      <DatePicker value={field.value} onChange={field.onChange} minDate={todayBusinessDate()} />
                    )}
                  />
                </FormField>
                <FormField label="Available again on" error={errors.endDate?.message} required>
                  <Controller
                    control={control}
                    name="endDate"
                    render={({ field }) => (
                      <DatePicker value={field.value} onChange={field.onChange} minDate={minEndDate} />
                    )}
                  />
                </FormField>
              </div>
              <FormField label="Reason" error={errors.reason?.message} required>
                <Input placeholder="AC replacement" prefix={<Wrench />} {...register("reason")} />
              </FormField>
            </form>
          )}
        </DialogBody>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Close
            </Button>
          </DialogClose>
          {canEdit && (
            <Button type="submit" form="room-block-form" loading={isSubmitting} loadingText="Scheduling…">
              Schedule
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
