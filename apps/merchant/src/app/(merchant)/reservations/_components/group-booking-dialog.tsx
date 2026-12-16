"use client";

import * as React from "react";
import { addDays } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Phone, User, UsersRound, X } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { DatePicker, parseDateValue, toDateValue } from "@orion/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatBDT } from "@orion/shared/format-currency";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { RATE_PLANS_QUERY_KEY, type RatePlan } from "@/app/(merchant)/rate-plans/_components/types";
import type { StayQuote } from "@/app/(merchant)/rate-plans/_components/use-stay-quote";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";

const NO_PLAN = "NONE";

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter a group name").max(200),
    guestPhone: z.string().trim().min(1, "Enter the contact's phone number").max(30),
    guestName: z.string().trim().min(1, "Enter the contact's name").max(200),
    guestEmail: z.string().trim().max(200).optional(),
    checkInDate: z.string().min(1, "Select a check-in date"),
    checkOutDate: z.string().min(1, "Select a check-out date"),
    ratePlanId: z.string(),
    roomIds: z.array(z.string()).min(2, "Pick at least two rooms"),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((v) => v.checkOutDate > v.checkInDate, {
    message: "Check-out date must be after check-in date",
    path: ["checkOutDate"],
  });
type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  name: "",
  guestPhone: "",
  guestName: "",
  guestEmail: "",
  checkInDate: "",
  checkOutDate: "",
  ratePlanId: NO_PLAN,
  roomIds: [],
  notes: "",
};

interface CalendarData {
  rooms: { id: string; roomNumber: string; status: string; roomType: { name: string } }[];
  stays: { roomId: string; status: string }[];
  blocks: { roomId: string }[];
}

function nightsBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Several rooms for one contact and one set of dates — booked all together or not at all. */
export function GroupBookingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const [checkInDate, checkOutDate, roomIds, ratePlanId] = useWatch({
    control,
    name: ["checkInDate", "checkOutDate", "roomIds", "ratePlanId"],
  });

  React.useEffect(() => {
    if (open) reset(EMPTY);
  }, [open, reset]);

  const nights = checkInDate && checkOutDate > checkInDate ? nightsBetween(checkInDate, checkOutDate) : 0;
  // The calendar endpoint answers "which rooms are free for every night" in one call.
  const { data: calendar, isFetching } = useQuery({
    queryKey: [...RESERVATIONS_QUERY_KEY, "calendar", checkInDate, nights],
    queryFn: () => api.get<CalendarData>(`/api/reservations/calendar?from=${checkInDate}&days=${nights}`),
    enabled: open && nights > 0 && nights <= 62,
  });
  const taken = new Set([
    ...(calendar?.stays ?? []).filter((s) => s.status !== "CHECKED_OUT").map((s) => s.roomId),
    ...(calendar?.blocks ?? []).map((b) => b.roomId),
  ]);
  const rooms = (calendar?.rooms ?? []).map((room) => ({
    ...room,
    free: room.status !== "OUT_OF_SERVICE" && !taken.has(room.id),
  }));

  // A booked-up room drops out of the selection when the dates change.
  React.useEffect(() => {
    if (!calendar) return;
    const free = new Set(rooms.filter((r) => r.free).map((r) => r.id));
    if (roomIds.some((id) => !free.has(id))) setValue("roomIds", roomIds.filter((id) => free.has(id)));
  }, [calendar, rooms, roomIds, setValue]);

  const { data: plansData } = useQuery({
    queryKey: RATE_PLANS_QUERY_KEY,
    queryFn: () => api.get<{ ratePlans: RatePlan[] }>("/api/rate-plans"),
    enabled: open,
  });
  const plans = (plansData?.ratePlans ?? []).filter((p) => p.kind === "CORPORATE" && p.active);
  const plan = ratePlanId === NO_PLAN ? undefined : ratePlanId;

  const quotes = useQueries({
    queries: roomIds.map((roomId) => ({
      queryKey: ["rate-plans", "quote", { roomId, checkInDate, checkOutDate, ratePlanId: plan }],
      queryFn: () =>
        api.get<StayQuote>(
          `/api/rate-plans/quote?${new URLSearchParams({ roomId, checkInDate, checkOutDate, ...(plan ? { ratePlanId: plan } : {}) })}`,
        ),
      enabled: nights > 0,
    })),
  });
  const total = quotes.every((q) => q.data) ? quotes.reduce((sum, q) => sum + Number(q.data!.total), 0) : null;

  const minCheckOut = React.useMemo(() => {
    const parsed = parseDateValue(checkInDate || undefined);
    return parsed ? toDateValue(addDays(parsed, 1)) : undefined;
  }, [checkInDate]);

  async function onSubmit({ ratePlanId: picked, ...values }: FormValues) {
    try {
      const result = await api.post<{ reservations: unknown[] }>("/api/reservations/groups", {
        ...values,
        ratePlanId: picked === NO_PLAN ? null : picked,
      });
      toast.success(`Group booked — ${result.reservations.length} rooms.`);
      onOpenChange(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't book the group.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Group booking</DialogTitle>
          <DialogDescription>
            Several rooms for one contact and the same dates. Every room is booked, or none — each gets its own
            reservation and folio.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label="Group name" error={errors.name?.message} required>
              <Input placeholder="Rahman wedding party" prefix={<UsersRound />} autoFocus {...register("name")} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Contact phone" error={errors.guestPhone?.message} required>
                <Input placeholder="01XXXXXXXXX" prefix={<Phone />} {...register("guestPhone")} />
              </FormField>
              <FormField label="Contact name" error={errors.guestName?.message} required>
                <Input prefix={<User />} {...register("guestName")} />
              </FormField>
              <FormField label="Email" error={errors.guestEmail?.message} optional>
                <Input type="email" prefix={<Mail />} {...register("guestEmail")} />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Check-in" error={errors.checkInDate?.message} required>
                <Controller
                  control={control}
                  name="checkInDate"
                  render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
                />
              </FormField>
              <FormField label="Check-out" error={errors.checkOutDate?.message} required>
                <Controller
                  control={control}
                  name="checkOutDate"
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} minDate={minCheckOut} />
                  )}
                />
              </FormField>
              <Controller
                control={control}
                name="ratePlanId"
                render={({ field, fieldState }) => (
                  <FormField label="Rate plan" optional error={fieldState.error?.message}>
                    <Combobox
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value}
                      onChange={(value) => field.onChange(value ?? NO_PLAN)}
                      options={[
                        { value: NO_PLAN, label: "Standard rates" },
                        ...plans.map((plan) => ({ value: plan.id, label: plan.name })),
                      ]}
                      placeholder="Choose a rate plan"
                      searchPlaceholder="Search rate plans…"
                      clearable={false}
                      modal
                    />
                  </FormField>
                )}
              />
            </div>

            {nights === 0 ? (
              <p className="text-sm text-muted-foreground">Pick the dates to see which rooms are free.</p>
            ) : nights > 62 ? (
              <p className="text-sm text-destructive">A group stay can be at most 62 nights.</p>
            ) : (
              <Controller
                control={control}
                name="roomIds"
                render={({ field, fieldState }) => (
                  <div className="space-y-2">
                    <FormField label="Rooms" error={fieldState.error?.message} required>
                      <Combobox
                        ref={field.ref}
                        onBlur={field.onBlur}
                        onChange={(value) => {
                          if (value && !field.value.includes(value)) field.onChange([...field.value, value]);
                        }}
                        options={rooms.filter((room) => !field.value.includes(room.id)).map((room) => ({
                          value: room.id,
                          label: `Room ${room.roomNumber} · ${room.roomType.name}`,
                          description: room.free ? undefined : "Unavailable for these dates",
                          disabled: !room.free,
                        }))}
                        placeholder="Add a room"
                        searchPlaceholder="Search by room number or type…"
                        emptyText="No matching rooms to add."
                        loading={isFetching && !calendar}
                        clearable={false}
                        modal
                      />
                    </FormField>
                    {field.value.length > 0 && (
                      <ul aria-label="Selected rooms" className="flex flex-wrap gap-2">
                        {field.value.map((id) => {
                          const room = rooms.find((candidate) => candidate.id === id);
                          if (!room) return null;
                          const label = `Room ${room.roomNumber} · ${room.roomType.name}`;
                          return (
                            <li key={id} className="min-w-0 max-w-full">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-auto max-w-full whitespace-normal py-1.5"
                                aria-label={`Remove ${label}`}
                                onClick={() => field.onChange(field.value.filter((selectedId) => selectedId !== id))}
                              >
                                {label}
                                <X aria-hidden="true" />
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              />
            )}

            {roomIds.length > 0 && nights > 0 && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm">
                <span className="text-muted-foreground">
                  {roomIds.length} room{roomIds.length === 1 ? "" : "s"} × {nights} night{nights === 1 ? "" : "s"}
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {total === null ? "…" : formatBDT(total.toFixed(2))}
                </span>
              </div>
            )}

            <FormField label="Notes" error={errors.notes?.message} optional>
              <Textarea rows={2} placeholder="Copied to every room's reservation" {...register("notes")} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Booking…">
              Book {roomIds.length > 0 ? `${roomIds.length} rooms` : "group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
