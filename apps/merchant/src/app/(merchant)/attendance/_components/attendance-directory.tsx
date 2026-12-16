"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, UsersRound } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { api, ApiError } from "@orion/shared/api/client";
import { formatCalendarDate, readCalendarDate, todayBusinessDate } from "@orion/shared/format-date";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { MARKET_TIMEZONE } from "@orion/shared/market";
import { PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { DatePicker } from "@orion/ui/date-picker";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@orion/ui/dropdown";
import { EmptyState } from "@orion/ui/empty-state";
import { FormField } from "@orion/ui/form-field";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { SearchInput } from "@orion/ui/search-input";
import { Skeleton } from "@orion/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { toast } from "@orion/ui/toast";
import { ATTENDANCE_STATUS_LABEL, EMPLOYEES_QUERY_KEY, type AttendanceStatus } from "../../staff/_components/employee-query";
import type { PaginationMeta } from "../../staff/_components/types";

const STATUS_OPTIONS = ["PRESENT", "LATE", "ABSENT", "LEAVE"] as const;
const STATUS_VARIANTS = { PRESENT: "success", LATE: "warning", ABSENT: "destructive", LEAVE: "info" } as const;

interface AttendanceRow {
  id: string;
  name: string;
  status: AttendanceStatus | null;
  checkedInAt: string | null;
  automatic: boolean;
  awaitingCheckIn: boolean;
  approvedLeave: boolean;
}

interface AttendanceResponse {
  date: string;
  data: AttendanceRow[];
  pagination: PaginationMeta;
}

export function AttendanceDirectory({ organizationId }: { organizationId: string }) {
  const table = useTablePagination();
  const { params, page, pageSize, setFilters } = table;
  const today = todayBusinessDate();
  const requestedDate = readCalendarDate(params.get("date"));
  const date = requestedDate && requestedDate <= today ? requestedDate : today;
  const search = (params.get("search") ?? "").slice(0, 200);
  const debouncedSearch = useDebouncedValue(search.trim(), 350);
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ["attendance", "directory", organizationId, { date, search: debouncedSearch, page, pageSize }],
    queryFn: () => api.get<AttendanceResponse>(`/api/employees/attendance?${new URLSearchParams({
      date, search: debouncedSearch, page: String(page), pageSize: String(pageSize),
    })}`),
  });

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Attendance</h1>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Date" className="w-44">
          <DatePicker value={date} maxDate={today} onChange={(value) => setFilters({ date: value })} />
        </FormField>
        <SearchInput value={search} maxLength={200} aria-label="Search employee names" placeholder="Search employee names…"
          className="w-full sm:max-w-sm" onChange={(event) => setFilters({ search: event.target.value }, true)}
          onClear={() => setFilters({ search: null })} loading={isFetching && !isPending} />
      </div>

      {isPending ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError description="Couldn’t load attendance." action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
        </Card>
      ) : data.data.length === 0 ? (
        <Card className="p-6"><EmptyState icon={<UsersRound />} title={search ? "No matching employees" : "No employees yet"} /></Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Check-in time</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((employee) => (
              <TableRow key={`${data.date}:${employee.id}`}>
                <TableCell className="font-medium">{employee.name}</TableCell>
                <TableCell className="whitespace-nowrap">{formatCalendarDate(data.date)}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {employee.checkedInAt ? (
                    <time dateTime={employee.checkedInAt}>
                      {formatInTimeZone(employee.checkedInAt, MARKET_TIMEZONE,
                        formatInTimeZone(employee.checkedInAt, MARKET_TIMEZONE, "yyyy-MM-dd") === data.date ? "p" : "d MMM yyyy, p")}
                    </time>
                  ) : "—"}
                </TableCell>
                <TableCell>
                  {employee.status ? (
                    <Badge variant={STATUS_VARIANTS[employee.status]}>
                      {ATTENDANCE_STATUS_LABEL[employee.status]}{employee.automatic && " (automatic)"}
                    </Badge>
                  ) : (
                    <span className="whitespace-nowrap text-sm text-muted-foreground">
                      {employee.awaitingCheckIn ? "Awaiting check-in" : "Unrecorded"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {employee.approvedLeave ? <span className="text-sm text-muted-foreground">Approved leave</span>
                    : <AttendanceActions employee={employee} date={data.date} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <TablePagination state={table} meta={data?.pagination} />
    </section>
  );
}

function AttendanceActions({ employee, date }: { employee: AttendanceRow; date: string }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (status: AttendanceStatus | null) =>
      api.put(`/api/employees/${encodeURIComponent(employee.id)}/attendance/${date}`, { status }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["own-check-in"] }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
      ]);
      toast.success("Attendance updated.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn’t update attendance."),
  });

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button size="sm" variant="outline" loading={save.isPending} loadingText="Saving…"
          aria-label={`Attendance actions for ${employee.name}`}>
          Actions <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownTrigger>
      <DropdownContent align="end">
        {STATUS_OPTIONS.map((status) => (
          <DropdownItem key={status}
            disabled={!employee.automatic && status === employee.status && (status !== "PRESENT" || !!employee.checkedInAt)}
            onSelect={() => save.mutate(status)}>
            {status === "PRESENT" ? "Mark present" : ATTENDANCE_STATUS_LABEL[status]}
          </DropdownItem>
        ))}
        {employee.status && !employee.automatic && (
          <>
            <DropdownSeparator />
            <DropdownItem destructive onSelect={() => save.mutate(null)}>Clear entry</DropdownItem>
          </>
        )}
      </DropdownContent>
    </Dropdown>
  );
}
