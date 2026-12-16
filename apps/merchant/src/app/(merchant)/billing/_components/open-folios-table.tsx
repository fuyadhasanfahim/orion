"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Wallet } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { api } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { formatCalendarDate } from "@orion/shared/format-date";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import {
  OPEN_FOLIOS_QUERY_KEY,
  type OpenFolioItem,
} from "@orion/shared/billing";
import {
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_VARIANT,
} from "@/app/(merchant)/reservations/_components/reservation-status";
import { FolioDialog } from "@/app/(merchant)/reservations/_components/folio-dialog";
import type { ReservationStatus } from "@/app/(merchant)/reservations/_components/types";
import { IconButton } from "@orion/ui/icon-button";

export function OpenFoliosTable({ access }: { access: TenantContext["access"] }) {
  const [folioId, setFolioId] = React.useState<string | null>(null);
  const pagination = useTablePagination("folio");
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...OPEN_FOLIOS_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ folios: OpenFolioItem[]; pagination: PageMeta }>(`/api/billing/folios?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
  });

  if (isLoading) {
    return (
      <Card className="space-y-3 p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load open folios."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const folios = data?.folios ?? [];

  return (
    <>
      {folios.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Wallet />}
            title="No open folios"
            description="Stays show up here once a guest checks in or a payment/charge is recorded on their reservation."
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Stay</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {folios.map((folio) => {
                const status = folio.status as ReservationStatus;
                return (
                  <TableRow key={folio.reservationId}>
                    <TableCell>
                      <p className="font-medium text-foreground">{folio.guestName}</p>
                      <p className="text-xs whitespace-nowrap text-muted-foreground">
                        Room {folio.roomNumber} · {formatCalendarDate(folio.checkInDate)} →{" "}
                        {formatCalendarDate(folio.checkOutDate)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant={RESERVATION_STATUS_VARIANT[status]} dot>
                          {RESERVATION_STATUS_LABEL[status]}
                        </Badge>
                        {folio.invoiceBlockedReason === null ? (
                          <span className="flex items-center gap-1 text-xs text-success">
                            <CheckCircle2 className="size-3" /> Ready to invoice
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground" title={folio.invoiceBlockedReason}>
                            {status === "PENDING" || status === "CONFIRMED"
                              ? "Invoice after check-in"
                              : "Nothing to bill yet"}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{formatMoney(folio.paid)}</TableCell>
                    <TableCell className="text-right">
                      <p className="font-medium text-foreground">{formatMoney(folio.balance)}</p>
                      <p className="text-xs whitespace-nowrap text-muted-foreground">of {formatMoney(folio.total)}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      <IconButton label="Open folio" icon={<Wallet />} onClick={() => setFolioId(folio.reservationId)} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />
        </>
      )}

      <FolioDialog
        reservationId={folioId}
        onOpenChange={(open) => !open && setFolioId(null)}
        canBill={can(access, "billing.manage")}
        canVoid={can(access, "billing.void")}
        canDiscount={can(access, "billing.discount")}
      />
    </>
  );
}
