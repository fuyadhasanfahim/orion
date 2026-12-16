"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { Badge } from "@orion/ui/badge";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { RoomStatusControl } from "@/app/(merchant)/rooms/_components/room-status-control";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(merchant)/rooms/_components/room-status";
import { HOUSEKEEPING_QUERY_KEY } from "./housekeeping-query";
import { HousekeepingSummary } from "./housekeeping-summary";
import type { HousekeepingRoomItem, RoomStatus } from "./types";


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
  const canEditStatus = can(access, "rooms.status");
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const status = params.get("status");
  const filter = FILTER_TABS.find((tab) => tab.value === status)?.value ?? "ALL";

  const summary = useQuery({
    queryKey: HOUSEKEEPING_QUERY_KEY,
    queryFn: () => api.get<{ rooms: HousekeepingRoomItem[] }>("/api/housekeeping/rooms?status=ALL"),
  });
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...HOUSEKEEPING_QUERY_KEY, filter, page, pageSize],
    queryFn: () => api.get<{ rooms: HousekeepingRoomItem[]; pagination: PageMeta }>(
      `/api/housekeeping/rooms?${paginationQuery(page, pageSize)}&status=${filter}`,
    ),
    placeholderData: (previous) => previous,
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

  const visibleRooms = data?.rooms ?? [];

  return (
    <div className="space-y-4">
      {summary.data && <HousekeepingSummary rooms={summary.data.rooms} />}

      <Tabs value={filter} onValueChange={(value) => setFilters({ status: value === "ALL" ? null : value })}>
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
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
    </div>
  );
}
