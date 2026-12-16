"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { IconButton } from "@orion/ui/icon-button";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { api } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { formatMoney } from "@orion/shared/format-currency";
import { formatDateTime } from "@orion/shared/format-date";
import { INVOICES_QUERY_KEY, type InvoiceListItem } from "@orion/shared/billing";

export function InvoicesTable() {
  const pagination = useTablePagination("invoice");
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...INVOICES_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ invoices: InvoiceListItem[]; pagination: PageMeta }>(`/api/billing/invoices?${paginationQuery(page, pageSize)}`),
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
          description="Couldn't load invoices."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const invoices = data?.invoices ?? [];
  if (invoices.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<FileText />}
          title="No invoices yet"
          description="Invoices appear here once you issue one from a folio (after the guest checks in). See Open folios."
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead>Guest</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Paid</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => {
            const balance = Number(invoice.balance);
            return (
              <TableRow key={invoice.id}>
                <TableCell>
                  <p
                    className={cn(
                      "font-medium whitespace-nowrap text-foreground",
                      invoice.voided && "text-muted-foreground line-through",
                    )}
                  >
                    {invoice.number}
                  </p>
                  <p className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(invoice.issuedAt)}</p>
                </TableCell>
                <TableCell>
                  <p className="text-foreground">{invoice.guestName}</p>
                  <p className="text-xs text-muted-foreground">Room {invoice.roomNumber}</p>
                </TableCell>
                <TableCell className="text-right">{formatMoney(invoice.total)}</TableCell>
                <TableCell className="text-right">{formatMoney(invoice.paid)}</TableCell>
                <TableCell className="text-right">
                  {invoice.voided ? (
                    <div>
                      <Badge variant="neutral">Void</Badge>
                      <p className="mt-1 ml-auto max-w-48 whitespace-normal text-xs text-muted-foreground">{invoice.voided.reason}</p>
                    </div>
                  ) : balance === 0 ? (
                    <Badge variant="success" dot>
                      Paid
                    </Badge>
                  ) : balance > 0 ? (
                    <Badge variant="destructive">{formatMoney(invoice.balance)} due</Badge>
                  ) : (
                    <Badge variant="warning">{formatMoney(String(-balance))} owed to guest</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end">
                    <IconButton label="View invoice" icon={<FileText />} href={`/billing/invoices/${invoice.id}`} />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />
    </>
  );
}
