"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble, Pencil, Trash2, Wrench } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { ConfirmModal } from "@orion/ui/modal";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatBDT } from "@orion/shared/format-currency";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { ROOMS_QUERY_KEY } from "./rooms-query";
import { ROOM_TYPES_QUERY_KEY } from "../../room-types/_components/room-types-query";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomStatusControl } from "./room-status-control";
import { RoomBlocksDialog } from "./room-blocks-dialog";
import { Badge } from "@orion/ui/badge";
import { formatCalendarDate } from "@orion/shared/format-date";
import type { RoomListItem } from "./types";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { IconButton } from "@orion/ui/icon-button";


export function RoomsTable({ access }: { access: TenantContext["access"] }) {
  const queryClient = useQueryClient();
  const canEditStatus = can(access, "rooms.status");
  const canManageRooms = can(access, "rooms.manage");
  const [editing, setEditing] = React.useState<{ open: boolean; room: RoomListItem | null }>({
    open: false,
    room: null,
  });
  const [deleting, setDeleting] = React.useState<RoomListItem | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [maintenanceRoom, setMaintenanceRoom] = React.useState<RoomListItem | null>(null);

  const pagination = useTablePagination();
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...ROOMS_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ rooms: RoomListItem[]; pagination: PageMeta }>(`/api/rooms?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
  });

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/rooms/${deleting.id}`);
      toast.success("Room deleted.");
      setDeleting(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't delete this room. Please try again.";
      toast.error(message);
    } finally {
      setDeleteLoading(false);
    }
  }

  if (isLoading) {
    return (
      <Card className="space-y-3 p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load rooms."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const rooms = data?.rooms ?? [];

  if (rooms.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<BedDouble />}
          title="No rooms yet"
          description="Add your first room to start building your hotel's inventory."
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Room</TableHead>
            <TableHead>Room Type</TableHead>
            <TableHead>Floor</TableHead>
            <TableHead>Capacity</TableHead>
            <TableHead>Base Price</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rooms.map((room) => (
            <TableRow key={room.id}>
              <TableCell>{room.roomNumber}</TableCell>
              <TableCell>{room.roomType.name}</TableCell>
              <TableCell>{room.floor}</TableCell>
              <TableCell>{room.roomType.capacity} guests</TableCell>
              <TableCell>{formatBDT(room.roomType.basePrice)}</TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2">
                  <RoomStatusControl room={room} canEdit={canEditStatus} />
                  {room.activeBlock && (
                    <div>
                      <Badge variant="destructive">Maintenance until {formatCalendarDate(room.activeBlock.endDate)}</Badge>
                      <p className="mt-1 max-w-48 whitespace-normal text-xs text-muted-foreground">{room.activeBlock.reason}</p>
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <IconButton label="Maintenance schedule" icon={<Wrench />} onClick={() => setMaintenanceRoom(room)} />
                  {canManageRooms && (
                    <>
                      <IconButton label="Edit" icon={<Pencil />} onClick={() => setEditing({ open: true, room })} />
                      <IconButton label="Delete" icon={<Trash2 />} onClick={() => setDeleting(room)} />
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />

      <RoomFormDialog
        open={editing.open}
        room={editing.room}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />

      <RoomBlocksDialog
        room={maintenanceRoom}
        canEdit={canManageRooms}
        onOpenChange={(open) => !open && setMaintenanceRoom(null)}
      />

      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete room"
        description={deleting ? `Delete room "${deleting.roomNumber}"? This cannot be undone.` : undefined}
        confirmText="Delete"
        destructive
        loading={deleteLoading}
        onConfirm={handleDelete}
      />
    </>
  );
}
