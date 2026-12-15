"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, badgeVariants } from "@orion/ui/badge";
import { Dropdown, DropdownTrigger, DropdownContent, DropdownItem } from "@orion/ui/dropdown";
import { Spinner } from "@orion/ui/spinner";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { ROOMS_QUERY_KEY } from "./rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(merchant)/housekeeping/_components/housekeeping-query";
import { RESERVATIONS_QUERY_KEY } from "@/app/(merchant)/reservations/_components/reservations-query";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT, ROOM_STATUS_TRANSITIONS } from "./room-status";
import type { RoomListItem, RoomStatus } from "./types";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";

/**
 * Status badge that doubles as the room's status-change control: clicking it
 * opens a menu of only the statuses the backend transition matrix allows
 * from the room's current status (room.service.ts remains authoritative —
 * this list only decides what's worth *offering*, the server still enforces
 * it). Read-only users get the plain, non-interactive badge instead.
 */
// Only the fields the control actually needs — lets the Housekeeping page
// reuse this same control with its own (differently shaped) list item
// instead of a duplicate status-control component.
type StatusControlRoom = Pick<RoomListItem, "id" | "roomNumber" | "status">;

export function RoomStatusControl({
  room,
  canEdit,
}: {
  room: StatusControlRoom;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = React.useState(false);

  const badge = (
    <Badge variant={ROOM_STATUS_VARIANT[room.status]} dot>
      {ROOM_STATUS_LABEL[room.status]}
    </Badge>
  );

  if (!canEdit) return badge;

  const nextStatuses = ROOM_STATUS_TRANSITIONS[room.status];

  async function handleSelect(nextStatus: RoomStatus) {
    setSaving(true);
    try {
      await api.patch(`/api/rooms/${room.id}/status`, { status: nextStatus });
      toast.success("Room status updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: HOUSEKEEPING_QUERY_KEY }),
        // Reservations show each room's readiness for check-in.
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't update room status. Please try again.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dropdown>
      <DropdownTrigger
        disabled={saving}
        className={cn(
          badgeVariants({ variant: ROOM_STATUS_VARIANT[room.status] }),
          "cursor-pointer outline-none transition-opacity hover:opacity-80",
          "focus-visible:ring-2 focus-visible:ring-ring",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        aria-label={`Change status for room ${room.roomNumber} (currently ${ROOM_STATUS_LABEL[room.status]})`}
      >
        {saving ? (
          <Spinner size="sm" className="size-3" />
        ) : (
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        )}
        {ROOM_STATUS_LABEL[room.status]}
        <ChevronDown className="size-3" aria-hidden="true" />
      </DropdownTrigger>
      <DropdownContent align="start">
        {nextStatuses.map((status) => (
          <DropdownItem key={status} disabled={saving} onSelect={() => handleSelect(status)}>
            {ROOM_STATUS_LABEL[status]}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
