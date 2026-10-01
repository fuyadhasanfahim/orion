"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/format-currency";
import { formatCalendarDate } from "@/lib/format-date";
import { hasTenantRole } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import {
  BILLING_ROLES,
  BILLING_VOID_ROLES,
  OPEN_FOLIOS_QUERY_KEY,
  type OpenFolioItem,
} from "@/lib/billing";
import {
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_VARIANT,
} from "@/app/(tenant)/reservations/_components/reservation-status";
import { FolioDialog } from "@/app/(tenant)/reservations/_components/folio-dialog";
import type { ReservationStatus } from "@/app/(tenant)/reservations/_components/types";

export function OpenFoliosTable({ access }: { access: TenantContext["access"] }) {
  const [folioId, setFolioId] = React.useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: OPEN_FOLIOS_QUERY_KEY,
    queryFn: () => api.get<{ folios: OpenFolioItem[] }>("/api/billing/folios"),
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
                    <Button variant="outline" size="sm" icon={<Wallet />} onClick={() => setFolioId(folio.reservationId)}>
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <FolioDialog
        reservationId={folioId}
        onOpenChange={(open) => !open && setFolioId(null)}
        canBill={hasTenantRole(access, BILLING_ROLES)}
        canVoid={hasTenantRole(access, BILLING_VOID_ROLES)}
      />
    </>
  );
}
