"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Receipt } from "lucide-react";
import { api, ApiError } from "@orion/shared/api/client";
import { formatCalendarDate, readCalendarDate, todayBusinessDate } from "@orion/shared/format-date";
import { formatMoney, formatSignedMoney } from "@orion/shared/format-currency";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { EmptyState } from "@orion/ui/empty-state";
import { TablePagination, useTablePagination, useUrlFilters } from "@orion/ui/pagination";
import { Skeleton } from "@orion/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { RangePicker } from "@/app/(merchant)/reports/_components/range-picker";
import type { DateRange } from "@/app/(merchant)/reports/_components/report-types";
import { ExpenseDialog } from "./expense-dialog";
import { EXPENSE_CATEGORIES, type AccountingOverview, type Expense, type ExpenseList } from "./accounting-types";

export function AccountingPageClient({ organizationId, canRecordExpense, canViewPayroll }: {
  organizationId: string;
  canRecordExpense: boolean;
  canViewPayroll: boolean;
}) {
  const { params, setParams } = useUrlFilters();
  const today = todayBusinessDate();
  const from = readCalendarDate(params.get("from"));
  const to = readCalendarDate(params.get("to"));
  const range = from && to && to >= from ? { from, to } : { from: `${today.slice(0, 7)}-01`, to: today };
  const scope = ["accounting", organizationId] as const;
  const queryClient = useQueryClient();
  const [requestId, setRequestId] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...scope, "overview", range],
    queryFn: () => api.get<AccountingOverview>(`/api/accounting/overview?${new URLSearchParams(range)}`),
    refetchOnMount: "always",
  });

  async function expenseSaved(expense: Expense) {
    if (expense.paidOn < range.from || expense.paidOn > range.to) {
      setParams({ from: expense.paidOn, to: expense.paidOn, expensesPage: null });
    } else {
      setParams({ expensesPage: null });
    }
    await queryClient.invalidateQueries({ queryKey: scope });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Accounting</h1>
        <RangePicker value={range} onChange={({ from, to }) => setParams({ from, to, expensesPage: null })} />
      </div>

      {isLoading ? <Skeleton className="h-40 w-full" /> : error || !data ? (
        <Card className="p-6"><PageError description={error instanceof ApiError ? error.message : "Couldn't load accounting."} action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} /></Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Total title="Billed revenue" value={data.billedRevenue} description="Issued invoices, excluding VAT." />
            <Total title="Net collections" value={data.netCollections}>
              <Breakdown rows={[["Guest payments", data.guestPayments], ["Company payments", data.companyCollections], ["Refunds", data.refunds]]} />
            </Total>
            <Total title="Outstanding now" value={data.outstanding} description="Current balance across all dates.">
              <Breakdown rows={[["Guests", data.guestOutstanding], ["Companies", data.companyOutstanding]]} />
            </Total>
            <Total title="Total expenses" value={data.totalExpenses}>
              <Breakdown rows={[["Operating expenses", data.operatingExpenses], ["Paid payroll", data.paidPayroll]]} />
            </Total>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Paid payroll</CardTitle>
                <CardDescription>Net pay recorded as paid in the selected dates, grouped by pay month.</CardDescription>
              </div>
              {canViewPayroll && <Button asChild variant="outline" size="sm"><Link href="/payroll">Open payroll</Link></Button>}
            </CardHeader>
            <CardContent>
              {data.payroll.length > 0 ? (
                <Table>
                  <TableHeader><TableRow><TableHead>Pay month</TableHead><TableHead>Payslips paid</TableHead><TableHead className="text-right">Net pay</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.payroll.map(({ month, count, total }) => (
                      <TableRow key={month}>
                        <TableCell>{new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}</TableCell>
                        <TableCell>{count}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : <p className="text-sm text-muted-foreground">No payroll payments recorded in this period.</p>}
            </CardContent>
          </Card>
        </>
      )}

      <OperatingExpenses scope={scope} range={range} onRecord={canRecordExpense ? () => setRequestId(crypto.randomUUID()) : undefined} />
      {requestId && (
        <ExpenseDialog requestId={requestId} paidOn={range.to > today ? today : range.to} onClose={() => setRequestId(null)} onSaved={expenseSaved} />
      )}
    </div>
  );
}

function Total({ title, value, description, children }: {
  title: string;
  value: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="gap-1 px-4 py-4">
        <CardTitle className="text-sm">{title}</CardTitle>
        <p className="text-xl font-semibold tabular-nums">{formatSignedMoney(value)}</p>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
        {children}
      </CardHeader>
    </Card>
  );
}

function Breakdown({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-1 space-y-1 text-xs text-muted-foreground">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className="tabular-nums">{formatSignedMoney(value)}</dd></div>
      ))}
    </dl>
  );
}

function OperatingExpenses({ scope, range, onRecord }: { scope: readonly string[]; range: DateRange; onRecord?: () => void }) {
  const state = useTablePagination("expenses");
  const { page, pageSize } = state;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...scope, "expenses", range, page, pageSize],
    queryFn: () => api.get<ExpenseList>(`/api/accounting/expenses?${new URLSearchParams({ ...range, page: String(page), pageSize: String(pageSize) })}`),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>Operating expenses</CardTitle>
        {onRecord && <Button icon={<Plus />} onClick={onRecord}>Record expense</Button>}
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? <Skeleton className="h-28 w-full" /> : error ? (
          <PageError description={error instanceof ApiError ? error.message : "Couldn't load operating expenses."} action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
        ) : !data?.data.length ? (
          <EmptyState icon={<Receipt />} title="No operating expenses in this period" />
        ) : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Paid on</TableHead><TableHead>Description</TableHead><TableHead>Category</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {data.data.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell>{formatCalendarDate(expense.paidOn)}</TableCell>
                  <TableCell>{expense.description}</TableCell>
                  <TableCell>{EXPENSE_CATEGORIES[expense.category]}</TableCell>
                  <TableCell>{expense.reference ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(expense.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <TablePagination state={state} meta={data?.pagination} />
      </CardContent>
    </Card>
  );
}
