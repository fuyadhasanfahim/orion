"use client";

import * as React from "react";
import { addDays } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, BedDouble, Mail, Phone, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { DatePicker, parseDateValue, toDateValue } from "@/components/ui/date-picker";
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
import type { GuestSummary, ReservationListItem, RoomOption } from "./types";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { RATE_PLANS_QUERY_KEY, type RatePlan } from "@/app/(tenant)/rate-plans/_components/types";
import { useStayQuote } from "@/app/(tenant)/rate-plans/_components/use-stay-quote";
import { useT } from "@/lib/i18n/provider";

const schema = z
  .object({
    roomId: z.string().min(1, "Select a room"),
    guestName: z.string().trim().min(1, "Enter the guest's name").max(200),
    // Optional — server validates format when present, empty just means "no email".
    guestEmail: z.string().trim().max(200).optional(),
    guestPhone: z.string().trim().min(1, "Enter the guest's phone number").max(30),
    checkInDate: z.string().min(1, "Select a check-in date"),
    checkOutDate: z.string().min(1, "Select a check-out date"),
    notes: z.string().trim().max(2000).optional(),
    ratePlanId: z.string(),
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
  ratePlanId: "",
};

// Select needs a non-empty value for "no plan".
const NO_PLAN = "NONE";

// A phone needs to look roughly complete before it's worth a lookup —
// avoids firing a request on every keystroke while still being generous
// about exact formatting (spaces, dashes, +880 vs 0...).
function looksLikeCompletePhone(value: string): boolean {
  return value.replace(/\D/g, "").length >= 11;
}

export function ReservationFormDialog({
  open,
  onOpenChange,
  reservation,
  prefill,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create a new reservation; otherwise editing this one. */
  reservation: ReservationListItem | null;
  /** New reservation only: start with this room and these dates (e.g. from the calendar). */
  prefill?: { roomId: string; checkInDate: string; checkOutDate: string };
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });
  const roomId = useWatch({ control, name: "roomId" });
  const checkInDate = useWatch({ control, name: "checkInDate" });
  const guestPhone = useWatch({ control, name: "guestPhone" });
  const checkOutDate = useWatch({ control, name: "checkOutDate" });
  const ratePlanId = useWatch({ control, name: "ratePlanId" });

  // Season and weekend rates apply by themselves; only plans picked per
  // booking (corporate) are offered here.
  const { data: plansData } = useQuery({
    queryKey: RATE_PLANS_QUERY_KEY,
    queryFn: () => api.get<{ ratePlans: RatePlan[] }>("/api/rate-plans"),
    enabled: open,
  });
  const pickablePlans = (plansData?.ratePlans ?? []).filter(
    (p) => p.kind === "CORPORATE" && (p.active || p.id === reservation?.ratePlan?.id),
  );

  const { data: roomsData, isLoading: roomsLoading } = useQuery({
    queryKey: ROOM_OPTIONS_QUERY_KEY,
    queryFn: () => api.get<{ rooms: RoomOption[] }>("/api/rooms"),
    enabled: open,
  });
  const rooms = roomsData?.rooms ?? [];
  const selectedRoom = rooms.find((r) => r.id === roomId);

  // Check-out must be strictly after check-in — the calendar simply can't
  // select an invalid date, rather than letting the user submit one and
  // bouncing off a server error.
  const minCheckOutDate = React.useMemo(() => {
    const parsed = parseDateValue(checkInDate || undefined);
    return parsed ? toDateValue(addDays(parsed, 1)) : undefined;
  }, [checkInDate]);

  // Debounce the phone before looking it up — the guest either already
  // exists in this organization or doesn't, so one lightweight lookup per
  // pause in typing is enough; no need for a full autocomplete.
  const [debouncedPhone, setDebouncedPhone] = React.useState("");
  React.useEffect(() => {
    const next = looksLikeCompletePhone(guestPhone) ? guestPhone : "";
    const delay = next ? 400 : 0;
    const timer = setTimeout(() => setDebouncedPhone(next), delay);
    return () => clearTimeout(timer);
  }, [guestPhone]);

  const { data: guestLookupData } = useQuery({
    queryKey: ["reservations", "guests", "lookup", debouncedPhone],
    queryFn: () =>
      api.get<{ guest: GuestSummary | null }>(
        `/api/reservations/guests/lookup?phone=${encodeURIComponent(debouncedPhone)}`,
      ),
    enabled: open && debouncedPhone.length > 0,
  });
  const existingGuest = guestLookupData?.guest ?? null;

  // On edit, the reservation already has a linked guest, so the indicator
  // would be misleading on initial load ("existing guest" for the guest
  // that's already attached). Only show it once the phone has actually
  // changed from what the dialog opened with — i.e. a real new lookup.
  // `reservation` is only replaced by the parent when a *different* row is
  // opened, never while this dialog stays open — so its phone is a stable
  // stand-in for "the value the dialog opened with".
  const phoneChanged = guestPhone !== (reservation?.guestPhone ?? "");
  const showExistingGuestIndicator = existingGuest !== null && (!reservation || phoneChanged);

  // New reservation: only fills in blanks, never overwrites what the user
  // already typed. Edit reservation: a phone change that resolves to a
  // (possibly different) existing guest replaces name/email outright, same
  // as picking that guest fresh — the old values belonged to the old phone.
  //
  // `existingGuest` lags one render behind `guestPhone` right after any
  // reset() (a submit, or Cancel reopening the dialog): the debounce effect
  // above hasn't caught up yet, so `debouncedPhone` — and the lookup result
  // it drives — still belongs to whatever phone was in the field *before*
  // the reset. Guarding on `debouncedPhone === guestPhone` means we only
  // ever act on a lookup that actually corresponds to what's currently
  // typed; otherwise a reset that just blanked guestName would look like a
  // blank field waiting to be filled, and get re-filled with the previous
  // guest's name from the stale lookup.
  React.useEffect(() => {
    if (!existingGuest) return;
    if (debouncedPhone !== guestPhone) return;
    if (reservation && phoneChanged) {
      setValue("guestName", existingGuest.name);
      setValue("guestEmail", existingGuest.email ?? "");
      return;
    }
    if (!getValues("guestName")) setValue("guestName", existingGuest.name);
    if (!getValues("guestEmail")) setValue("guestEmail", existingGuest.email ?? "");
  }, [existingGuest, getValues, setValue, reservation, phoneChanged, debouncedPhone, guestPhone]);

  React.useEffect(() => {
    if (!open) return;
    reset(
      reservation
        ? {
            roomId: reservation.roomId,
            guestName: reservation.guestName,
            guestEmail: reservation.guestEmail ?? "",
            guestPhone: reservation.guestPhone,
            checkInDate: reservation.checkInDate,
            checkOutDate: reservation.checkOutDate,
            notes: "",
            ratePlanId: reservation.ratePlan?.id ?? NO_PLAN,
          }
        : { ...EMPTY_VALUES, ...prefill, ratePlanId: NO_PLAN },
    );
  }, [open, reservation, prefill, reset]);

  async function onSubmit({ ratePlanId: plan, ...rest }: FormValues) {
    const ratePlanId = plan === NO_PLAN ? null : plan;
    try {
      if (reservation) {
        // Changing the plan reprices the whole stay, so only send it when it changed.
        const planChanged = ratePlanId !== (reservation.ratePlan?.id ?? null);
        await api.patch(`/api/reservations/${reservation.id}`, planChanged ? { ...rest, ratePlanId } : rest);
        toast.success("Reservation updated.");
      } else {
        await api.post("/api/reservations", { ...rest, ratePlanId });
        toast.success("Reservation created.");
      }
      onOpenChange(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Couldn't save this reservation. Please try again.";
      toast.error(message);
    }
  }

  const noRooms = !roomsLoading && rooms.length === 0;
  const { data: quote } = useStayQuote(
    roomId && checkInDate && checkOutDate
      ? { roomId, checkInDate, checkOutDate, ratePlanId: ratePlanId && ratePlanId !== NO_PLAN ? ratePlanId : undefined }
      : null,
  );
  const planNames = [...new Set((quote?.nights ?? []).map((n) => n.plan).filter(Boolean))];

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
            <Alert variant="warning" title={t("Add a room first")}>
              {t("You need at least one room in your inventory before you can create a reservation.")}
            </Alert>
          </DialogBody>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <DialogBody className="space-y-4">
              {/* Phone first: it's how a returning guest is found, and a match
                  fills in the name and email below. */}
              <FormField label={t("Guest Phone")} error={errors.guestPhone?.message} required>
                <Input placeholder="01XXXXXXXXX" prefix={<Phone />} autoFocus {...register("guestPhone")} />
              </FormField>
              {showExistingGuestIndicator && (
                <p className="flex items-center gap-1.5 text-xs text-success">
                  <BadgeCheck className="size-3.5" />
                  {t("Existing guest — name and email filled in from their last visit.")}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={t("Guest Name")} error={errors.guestName?.message} required>
                  <Input placeholder={t("John Doe")} prefix={<User />} {...register("guestName")} />
                </FormField>
                <FormField label={t("Guest Email")} error={errors.guestEmail?.message} optional>
                  <Input
                    type="email"
                    placeholder="john@example.com"
                    prefix={<Mail />}
                    {...register("guestEmail")}
                  />
                </FormField>
              </div>

              <FormField label={t("Room")} error={errors.roomId?.message} required>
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
                        {rooms.map((room) => {
                          // Out-of-service rooms can't take a new/changed
                          // assignment, but the reservation's own current
                          // room stays selectable so an already-out-of-service
                          // room doesn't lock the whole reservation from edits
                          // that don't touch the room itself. The server is
                          // still the authoritative check either way.
                          const isOutOfService = room.status === "OUT_OF_SERVICE";
                          const isCurrentRoom = reservation?.roomId === room.id;
                          return (
                            <SelectItem
                              key={room.id}
                              value={room.id}
                              disabled={isOutOfService && !isCurrentRoom}
                            >
                              {room.roomNumber} · {room.roomType.name}
                              {isOutOfService ? " — Out of service" : ""}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              {selectedRoom && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BedDouble className="size-3.5" />
                  Room {selectedRoom.roomNumber} · {selectedRoom.roomType.name} ·{" "}
                  {formatBDT(selectedRoom.roomType.basePrice)} / night base
                </p>
              )}

              {pickablePlans.length > 0 && (
                <FormField label={t("Rate plan")} optional>
                  <Controller
                    control={control}
                    name="ratePlanId"
                    render={({ field }) => (
                      <Select value={field.value || NO_PLAN} onValueChange={field.onChange}>
                        <SelectTrigger>
                          {pickablePlans.find((p) => p.id === field.value)?.name ?? "Standard rates"}
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_PLAN}>{t("Standard rates")}</SelectItem>
                          {pickablePlans.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={t("Check-in")} error={errors.checkInDate?.message} required>
                  <Controller
                    control={control}
                    name="checkInDate"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t("Select date")}
                      />
                    )}
                  />
                </FormField>
                <FormField label={t("Check-out")} error={errors.checkOutDate?.message} required>
                  <Controller
                    control={control}
                    name="checkOutDate"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        minDate={minCheckOutDate}
                        placeholder={t("Select date")}
                      />
                    )}
                  />
                </FormField>
              </div>

              {quote && (
                <div className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">
                      {quote.nights.length} night{quote.nights.length === 1 ? "" : "s"}
                      {planNames.length > 0 ? ` · ${planNames.join(", ")}` : " · base price"}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{formatBDT(quote.total)}</span>
                  </div>
                  {reservation && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("At current rates — nights already booked keep their price unless the room type or plan changes.")}
                    </p>
                  )}
                </div>
              )}

              <FormField label={t("Notes")} error={errors.notes?.message} optional>
                <Textarea placeholder={t("Late arrival, extra pillows, etc.")} rows={3} {...register("notes")} />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  {t("Cancel")}
                </Button>
              </DialogClose>
              <Button type="submit" loading={isSubmitting} loadingText={t("Saving…")}>
                {t("Save")}
              </Button>
            </DialogFooter>
          </form>
        )}

        {noRooms && (
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {t("Cancel")}
              </Button>
            </DialogClose>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
