"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Pencil, Trash2 } from "lucide-react";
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
import { ROOM_TYPES_QUERY_KEY } from "./room-types-query";
import { RoomTypeFormDialog } from "./room-type-form-dialog";
import type { RoomTypeListItem } from "./types";

export function RoomTypesTable() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<{ open: boolean; roomType: RoomTypeListItem | null }>({
    open: false,
    roomType: null,
  });
  const [deleting, setDeleting] = React.useState<RoomTypeListItem | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ROOM_TYPES_QUERY_KEY,
    queryFn: () => api.get<{ roomTypes: RoomTypeListItem[] }>("/api/room-types"),
  });

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/room-types/${deleting.id}`);
      toast.success("Room type deleted.");
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ROOM_TYPES_QUERY_KEY });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't delete this room type. Please try again.";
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
          description="Couldn't load room types."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const roomTypes = data?.roomTypes ?? [];

  if (roomTypes.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<Layers />}
          title="No room types yet"
          description="Add your first room type to start categorizing your hotel's inventory."
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Capacity</TableHead>
            <TableHead>Base Price</TableHead>
            <TableHead>Rooms</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roomTypes.map((roomType) => (
            <TableRow key={roomType.id}>
              <TableCell>{roomType.name}</TableCell>
              <TableCell>{roomType.capacity} guests</TableCell>
              <TableCell>{formatBDT(roomType.basePrice)}</TableCell>
              <TableCell>{roomType.roomCount} rooms</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Pencil />}
                    onClick={() => setEditing({ open: true, roomType })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Trash2 />}
                    onClick={() => setDeleting(roomType)}
                  >
                    Delete
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <RoomTypeFormDialog
        open={editing.open}
        roomType={editing.roomType}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />

      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete room type"
        description={
          deleting
            ? `Delete "${deleting.name}"? This cannot be undone.`
            : undefined
        }
        confirmText="Delete"
        destructive
        loading={deleteLoading}
        onConfirm={handleDelete}
      />
    </>
  );
}
