"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble, Pencil, Trash2, Wrench } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import type { TenantContext } from "@/lib/tenant/context";
import { hasTenantRole } from "@/lib/tenant/access";
import { ROOMS_QUERY_KEY } from "./rooms-query";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomStatusControl } from "./room-status-control";
import { RoomBlocksDialog } from "./room-blocks-dialog";
import { Badge } from "@/components/ui/badge";
import { formatCalendarDate } from "@/lib/format-date";
import type { RoomListItem } from "./types";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";

// Mirrors the server's INVENTORY_MUTATION_ROLES (require-tenant-context.ts)
// — UI hint only, the backend re-checks every request.
const ROOM_STATUS_MUTATION_ROLES = ["OWNER", "ADMIN", "MANAGER"];

export function RoomsTable({ access }: { access: TenantContext["access"] }) {
  const queryClient = useQueryClient();
  const canEditStatus = hasTenantRole(access, ROOM_STATUS_MUTATION_ROLES);
  const [editing, setEditing] = React.useState<{ open: boolean; room: RoomListItem | null }>({
    open: false,
    room: null,
  });
  const [deleting, setDeleting] = React.useState<RoomListItem | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [maintenanceRoom, setMaintenanceRoom] = React.useState<RoomListItem | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ROOMS_QUERY_KEY,
    queryFn: () => api.get<{ rooms: RoomListItem[] }>("/api/rooms"),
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
                    <Badge variant="destructive" title={room.activeBlock.reason}>
                      Maintenance until {formatCalendarDate(room.activeBlock.endDate)}
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  <Button variant="outline" size="sm" icon={<Wrench />} onClick={() => setMaintenanceRoom(room)}>
                    Maintenance
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Pencil />}
                    onClick={() => setEditing({ open: true, room })}
                  >
                    Edit
                  </Button>
                  <Button variant="outline" size="sm" icon={<Trash2 />} onClick={() => setDeleting(room)}>
                    Delete
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <RoomFormDialog
        open={editing.open}
        room={editing.room}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />

      <RoomBlocksDialog
        room={maintenanceRoom}
        canEdit={canEditStatus}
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
