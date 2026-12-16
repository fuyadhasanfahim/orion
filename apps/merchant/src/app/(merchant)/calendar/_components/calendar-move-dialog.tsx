"use client";

import { useState } from "react";
import { Button } from "@orion/ui/button";
import { Alert } from "@orion/ui/alert";
import { Combobox } from "@orion/ui/combobox";
import { DatePicker } from "@orion/ui/date-picker";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatCalendarDate } from "@orion/shared/format-date";
import { useRefreshStay } from "../../reservations/_components/use-refresh-stay";
import { moveCheckOut, roomMoveIssue, type CalendarData, type CalendarMove } from "./calendar-move";

export function CalendarMoveDialog({
  data,
  move,
  onClose,
}: {
  data: CalendarData;
  move: CalendarMove;
  onClose: () => void;
}) {
  const { stay } = move;
  const checkedIn = stay.status === "CHECKED_IN";
  const refresh = useRefreshStay(stay.id);
  const [roomId, setRoomId] = useState(move.roomId);
  const [checkInDate, setCheckInDate] = useState(checkedIn ? stay.checkInDate : move.checkInDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const checkOutDate = moveCheckOut(stay, checkInDate);
  const room = data.rooms.find((item) => item.id === roomId);
  const originalRoom = data.rooms.find((item) => item.id === stay.roomId);
  const issue = room && roomMoveIssue(stay, room, checkInDate, checkOutDate, data);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || issue || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const path = `/api/reservations/${stay.id}`;
      if (checkedIn) {
        await api.post(`${path}/move-room`, { roomId });
      } else {
        await api.patch(path, {
          ...(roomId !== stay.roomId ? { roomId } : {}),
          ...(checkInDate !== stay.checkInDate ? { checkInDate, checkOutDate } : {}),
        });
      }
      await refresh();
      toast.success(`Moved ${stay.guestName} to room ${room.roomNumber}.`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't move the reservation. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{checkedIn ? "Move guest" : "Move reservation"}</DialogTitle>
          <DialogDescription>
            {stay.guestName} {originalRoom && `· Room ${originalRoom.roomNumber}`} · {formatCalendarDate(stay.checkInDate)} – {formatCalendarDate(stay.checkOutDate)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <DialogBody className="space-y-4">
            <FormField label="Destination room" required>
              <Combobox
                value={roomId}
                options={data.rooms.filter((item) => !checkedIn || item.id !== stay.roomId).map((item) => ({
                  value: item.id,
                  label: `${item.roomNumber} · ${item.roomType.name}`,
                  disabled: item.status === "OUT_OF_SERVICE",
                }))}
                onChange={(value) => { setRoomId(value ?? ""); setError(undefined); }}
                placeholder="Select a room"
                searchPlaceholder="Search rooms…"
                clearable={false}
                disabled={busy}
                modal
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Check-in">
                <DatePicker
                  value={checkInDate}
                  onChange={(value) => { setCheckInDate(value); setError(undefined); }}
                  disabled={checkedIn || busy}
                />
              </FormField>
              <div className="space-y-1.5 text-sm">
                <p className="font-medium">Check-out</p>
                <p className="flex h-9 items-center text-muted-foreground">{formatCalendarDate(checkOutDate)}</p>
              </div>
            </div>
            {(error || issue) && <Alert variant="destructive">{error || issue}</Alert>}
            <p className="text-xs text-muted-foreground">
              {checkedIn
                ? "Stay dates and booked rates stay the same. The previous room goes to housekeeping."
                : "The number of nights stays the same. Changing room type or dates can affect the rate."}
            </p>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={!room || Boolean(issue)} loading={busy}>
              {checkedIn ? "Move guest" : "Save move"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
