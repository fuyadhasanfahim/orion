"use client";

import * as React from "react";
import { addDays } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Phone, User, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { DatePicker, parseDateValue, toDateValue } from "@/components/ui/date-picker";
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
import { cn } from "@/lib/utils";
import { formatBDT } from "@/lib/format-currency";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { RATE_PLANS_QUERY_KEY, type RatePlan } from "@/app/(tenant)/rate-plans/_components/types";
import type { StayQuote } from "@/app/(tenant)/rate-plans/_components/use-stay-quote";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { useT } from "@/lib/i18n/provider";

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
  const t = useT();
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
          <DialogTitle>{t("Group booking")}</DialogTitle>
          <DialogDescription>
            {t("Several rooms for one contact and the same dates. Every room is booked, or none — each gets its own reservation and folio.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label={t("Group name")} error={errors.name?.message} required>
              <Input placeholder={t("Rahman wedding party")} prefix={<UsersRound />} autoFocus {...register("name")} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label={t("Contact phone")} error={errors.guestPhone?.message} required>
                <Input placeholder="01XXXXXXXXX" prefix={<Phone />} {...register("guestPhone")} />
              </FormField>
              <FormField label={t("Contact name")} error={errors.guestName?.message} required>
                <Input prefix={<User />} {...register("guestName")} />
              </FormField>
              <FormField label={t("Email")} error={errors.guestEmail?.message} optional>
                <Input type="email" prefix={<Mail />} {...register("guestEmail")} />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label={t("Check-in")} error={errors.checkInDate?.message} required>
                <Controller
                  control={control}
                  name="checkInDate"
                  render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
                />
              </FormField>
              <FormField label={t("Check-out")} error={errors.checkOutDate?.message} required>
                <Controller
                  control={control}
                  name="checkOutDate"
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} minDate={minCheckOut} />
                  )}
                />
              </FormField>
              <FormField label={t("Rate plan")} optional>
                <Controller
                  control={control}
                  name="ratePlanId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>{plans.find((p) => p.id === field.value)?.name ?? "Standard rates"}</SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_PLAN}>{t("Standard rates")}</SelectItem>
                        {plans.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </div>

            <FormField label={t("Rooms")} error={errors.roomIds?.message} required>
              <Controller
                control={control}
                name="roomIds"
                render={({ field }) =>
                  nights === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                      {t("Pick the dates to see which rooms are free.")}
                    </p>
                  ) : nights > 62 ? (
                    <p className="text-sm text-destructive">{t("A group stay can be at most 62 nights.")}</p>
                  ) : isFetching && !calendar ? (
                    <Skeleton className="h-24 w-full" />
                  ) : (
                    <div role="group" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {rooms.map((room) => {
                        const on = field.value.includes(room.id);
                        return (
                          <button
                            key={room.id}
                            type="button"
                            aria-pressed={on}
                            aria-label={`Room ${room.roomNumber}, ${room.roomType.name}${room.free ? "" : " — not free"}`}
                            disabled={!room.free}
                            title={room.free ? undefined : "Not free for these dates"}
                            onClick={() =>
                              field.onChange(on ? field.value.filter((id) => id !== room.id) : [...field.value, room.id])
                            }
                            className={cn(
                              "rounded-lg border px-2 py-1.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                              on
                                ? "border-accent bg-accent/15 text-foreground"
                                : "border-border bg-surface hover:border-border-strong",
                              !room.free && "cursor-not-allowed opacity-40",
                            )}
                          >
                            <span className="block font-medium">{room.roomNumber}</span>
                            <span className="block truncate text-xs text-muted-foreground">{room.roomType.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )
                }
              />
            </FormField>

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

            <FormField label={t("Notes")} error={errors.notes?.message} optional>
              <Textarea rows={2} placeholder={t("Copied to every room's reservation")} {...register("notes")} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {t("Cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText={t("Booking…")}>
              Book {roomIds.length > 0 ? `${roomIds.length} rooms` : "group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
