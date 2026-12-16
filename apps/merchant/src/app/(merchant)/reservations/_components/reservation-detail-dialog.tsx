"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Move, Receipt, Send } from "lucide-react";
import { Badge } from "@orion/ui/badge";
import { Skeleton } from "@orion/ui/skeleton";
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
import { Button } from "@orion/ui/button";
import { api, ApiError } from "@orion/shared/api/client";
import { toast } from "@orion/ui/toast";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { formatBDT } from "@orion/shared/format-currency";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { ReservationDetail } from "./types";
import { ROOM_STATUS_LABEL } from "@/app/(merchant)/rooms/_components/room-status";

interface ChannelResult {
  status: "sent" | "skipped" | "failed";
  reason?: string;
}

/** Re-sends the guest's booking confirmation; reports each channel. */
function SendConfirmationButton({ reservationId }: { reservationId: string }) {
  const [busy, setBusy] = React.useState(false);

  async function send() {
    setBusy(true);
    try {
      const result = await api.post<{ email: ChannelResult; sms: ChannelResult }>(
        `/api/reservations/${reservationId}/send-confirmation`,
      );
      const line = (label: string, c: ChannelResult) =>
        `${label}: ${c.status === "sent" ? "sent" : `${c.status}${c.reason ? ` — ${c.reason}` : ""}`}`;
      const anySent = result.email.status === "sent" || result.sms.status === "sent";
      (anySent ? toast.success : toast.error)(
        `${line("Email", result.email)}. ${line("SMS", result.sms)}.`,
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't send the confirmation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" icon={<Send />} loading={busy} loadingText="Sending…" onClick={send}>
      Send confirmation
    </Button>
  );
}

/** The group's name, plus bulk confirm / cancel for every room in it. */
function GroupActions({ group, canManage }: { group: { id: string; name: string }; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = React.useState<"confirm" | "cancel" | null>(null);

  async function run(action: "confirm" | "cancel") {
    setBusy(action);
    try {
      const { changed, skipped } = await api.post<{ changed: number; skipped: number }>(
        `/api/reservations/groups/${group.id}/${action}`,
      );
      toast.success(
        `${action === "confirm" ? "Confirmed" : "Cancelled"} ${changed} room${changed === 1 ? "" : "s"}` +
          (skipped > 0 ? ` (${skipped} already past that step)` : "") +
          ".",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update the group.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-medium">{group.name}</span>
      {canManage && (
        <>
          <Button size="sm" variant="outline" loading={busy === "confirm"} onClick={() => run("confirm")}>
            Confirm all
          </Button>
          <Button size="sm" variant="outline" loading={busy === "cancel"} onClick={() => run("cancel")}>
            Cancel all
          </Button>
        </>
      )}
    </span>
  );
}

/** "৳5,000" when every night costs the same, else "৳5,000 – ৳8,000". */
function describeRates(rates: string[]): string {
  if (rates.length === 0) return "—";
  const nums = rates.map(Number);
  const [min, max] = [Math.min(...nums), Math.max(...nums)];
  return min === max ? formatBDT(String(min)) : `${formatBDT(String(min))} – ${formatBDT(String(max))}`;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}

export function ReservationDetailDialog({
  open,
  onOpenChange,
  reservationId,
  canManage = false,
  onMove,
  onOpenFolio,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservationId: string | null;
  /** Offer the group's bulk confirm / cancel. */
  canManage?: boolean;
  onMove?: () => void;
  onOpenFolio?: () => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["reservations", reservationId],
    queryFn: () => api.get<ReservationDetail>(`/api/reservations/${reservationId}`),
    enabled: open && reservationId !== null,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="default">
        <DialogHeader>
          <DialogTitle>Reservation details</DialogTitle>
          <DialogDescription>Guest, room, and stay information.</DialogDescription>
        </DialogHeader>

        <DialogBody>
          {isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Guest" value={data.guestName} />
              <Field
                label="Status"
                value={
                  <Badge variant={RESERVATION_STATUS_VARIANT[data.status]} dot>
                    {RESERVATION_STATUS_LABEL[data.status]}
                  </Badge>
                }
              />
              <Field label="Email" value={data.guestEmail ?? "—"} />
              <Field label="Phone" value={data.guestPhone} />
              <Field label="Room" value={`${data.roomNumber} · ${data.roomType.name}`} />
              <Field label="Room Status" value={ROOM_STATUS_LABEL[data.roomStatus]} />
              <Field label="Nights" value={data.totalNights} />
              <Field label="Check-in" value={formatCalendarDate(data.checkInDate)} />
              <Field label="Check-out" value={formatCalendarDate(data.checkOutDate)} />
              <Field label="Nightly Rate" value={describeRates(data.nightlyRates)} />
              {data.ratePlan && <Field label="Rate Plan" value={data.ratePlan.name} />}
              <Field label="Total" value={formatBDT(data.totalAmount)} />
              <Field label="Created" value={formatDateTime(data.createdAt)} />
              {data.notes && <Field label="Notes" value={data.notes} />}
              {data.group && (
                <div className="sm:col-span-2">
                  <Field
                    label="Group"
                    value={<GroupActions group={data.group} canManage={canManage} />}
                  />
                </div>
              )}
            </dl>
          )}
        </DialogBody>
        <DialogFooter className="flex-wrap">
          {onOpenFolio && (
            <Button type="button" icon={<Receipt />} className="mr-auto" onClick={onOpenFolio}>
              Open folio
            </Button>
          )}
          {onMove && (
            <Button type="button" variant="outline" icon={<Move />} onClick={onMove}>
              {data?.status === "CHECKED_IN" ? "Move guest" : "Move reservation"}
            </Button>
          )}
          {canManage && data && ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(data.status) && (
            <SendConfirmationButton reservationId={data.id} />
          )}
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
