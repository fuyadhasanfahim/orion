"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { TenantContext } from "@/lib/tenant/context";
import { hasTenantRole } from "@/lib/tenant/access";
import { RoomStatusControl } from "@/app/(tenant)/rooms/_components/room-status-control";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(tenant)/rooms/_components/room-status";
import { HOUSEKEEPING_QUERY_KEY } from "./housekeeping-query";
import { HousekeepingSummary } from "./housekeeping-summary";
import type { HousekeepingRoomItem, RoomStatus } from "./types";

// Mirrors the server's INVENTORY_MUTATION_ROLES (require-tenant-context.ts)
// — the same role gate the Rooms page uses for room-status mutation, since
// Housekeeping mutates status through that same endpoint.
const ROOM_STATUS_MUTATION_ROLES = ["OWNER", "ADMIN", "MANAGER"];

type FilterTab = "ALL" | RoomStatus;

const FILTER_TABS: { value: FilterTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "DIRTY", label: "Dirty" },
  { value: "CLEANING", label: "Cleaning" },
  { value: "INSPECTED", label: "Inspected" },
  { value: "CLEAN", label: "Clean" },
  { value: "OUT_OF_SERVICE", label: "Out of service" },
];

export function HousekeepingTable({ access }: { access: TenantContext["access"] }) {
  const canEditStatus = hasTenantRole(access, ROOM_STATUS_MUTATION_ROLES);
  const [filter, setFilter] = React.useState<FilterTab>("ALL");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: HOUSEKEEPING_QUERY_KEY,
    queryFn: () => api.get<{ rooms: HousekeepingRoomItem[] }>("/api/housekeeping/rooms?status=ALL"),
  });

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
          description="Couldn't load housekeeping rooms."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const allRooms = data?.rooms ?? [];
  const visibleRooms =
    filter === "ALL" ? allRooms : allRooms.filter((item) => item.room.status === filter);

  return (
    <div className="space-y-4">
      <HousekeepingSummary rooms={allRooms} />

      <Tabs value={filter} onValueChange={(value) => setFilter(value as FilterTab)}>
        <TabsList>
          {FILTER_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {visibleRooms.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Sparkles />}
            title={filter === "ALL" ? "No rooms yet" : "No rooms match this filter."}
          />
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Room</TableHead>
              <TableHead>Room Type</TableHead>
              <TableHead>Floor</TableHead>
              <TableHead>Occupancy</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRooms.map(({ room, occupancy }) => (
              <TableRow key={room.id}>
                <TableCell>{room.roomNumber}</TableCell>
                <TableCell>{room.roomType.name}</TableCell>
                <TableCell>{room.floor}</TableCell>
                <TableCell>
                  <Badge variant={occupancy.occupied ? "info" : "neutral"}>
                    {occupancy.occupied ? "Occupied" : "Vacant"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={ROOM_STATUS_VARIANT[room.status]} dot>
                    {ROOM_STATUS_LABEL[room.status]}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <RoomStatusControl room={room} canEdit={canEditStatus} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
