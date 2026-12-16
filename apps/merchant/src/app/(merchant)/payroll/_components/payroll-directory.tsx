"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Pencil, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import { PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { EmptyState } from "@orion/ui/empty-state";
import { FormField } from "@orion/ui/form-field";
import { IconButton } from "@orion/ui/icon-button";
import { MonthPicker } from "@orion/ui/month-picker";
import { SearchInput } from "@orion/ui/search-input";
import { Skeleton } from "@orion/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { TablePagination, useTablePagination, useUrlFilters } from "@orion/ui/pagination";
import { toast } from "@orion/ui/toast";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { api, ApiError } from "@orion/shared/api/client";
import { todayBusinessDate } from "@orion/shared/format-date";
import type { EmployeeProfile } from "@/app/(merchant)/staff/_components/employee-query";
import type { PaginationMeta } from "@/app/(merchant)/staff/_components/types";
import { EmployeePayroll, type PayrollDialogMode, type PayrollPermissions, type PayrollStatus } from "./employee-payroll";

const MONTH = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
const ATTENDANCE = [
  ["PRESENT", "Present", "success"],
  ["LATE", "Late", "warning"],
  ["ABSENT", "Absent", "destructive"],
  ["LEAVE", "Leave", "info"],
] as const;
type DirectoryEmployee = Pick<EmployeeProfile, "id" | "name" | "department" | "designation"> & {
  attendance: Record<(typeof ATTENDANCE)[number][0], number>;
  payrollStatus: PayrollStatus | null;
};

export function PayrollDirectory({ organizationId, ...permissions }: { organizationId: string } & PayrollPermissions) {
  const table = useTablePagination();
  const { params, page, pageSize, setFilters } = table;
  const { setParams } = useUrlFilters();
  const [downloading, setDownloading] = useState<string | null>(null);
  const search = (params.get("search") ?? "").slice(0, 200);
  const requestedMonth = params.get("month") ?? "";
  const month = MONTH.test(requestedMonth) ? requestedMonth : todayBusinessDate().slice(0, 7);
  const employeeId = params.get("employee");
  const requestedAction = params.get("action");
  const mode = requestedAction === "pay" || requestedAction === "edit" ? requestedAction : "view";
  const debouncedSearch = useDebouncedValue(search, 400);
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["payroll", organizationId, "employees", { search: debouncedSearch, page, pageSize, month }],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), search: debouncedSearch, month });
      return api.get<{ data: DirectoryEmployee[]; pagination: PaginationMeta }>(`/api/payroll/employees?${query}`);
    },
  });

  function openPayroll(employee: DirectoryEmployee, action: PayrollDialogMode) {
    setParams({ employee: employee.id, action }, true);
  }

  async function downloadReceipt(employee: DirectoryEmployee) {
    if (downloading) return;
    setDownloading(employee.id);
    try {
      const file = await api.getBlob(`/api/payroll/employees/${encodeURIComponent(employee.id)}/${month}/receipt`);
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `payroll-receipt-${month}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't download the receipt. Please try again.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Payroll</h1>
        <p className="text-sm text-muted-foreground">Monthly pay, payslips and attendance. Present includes late arrivals.</p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FormField label="Employee search" className="w-full sm:w-72">
          <SearchInput
            id="payroll-search"
            value={search}
            maxLength={200}
            onChange={(event) => setFilters({ search: event.target.value }, true)}
            onClear={() => setFilters({ search: null })}
            placeholder="Search employees…"
            loading={isFetching && !isLoading}
          />
        </FormField>
        <FormField label="Pay month" className="ml-auto w-48 max-w-full">
          <MonthPicker value={month} onChange={(next) => setFilters({ month: next })} />
        </FormField>
      </div>
      {isLoading ? <Skeleton className="h-40 w-full" /> : isError ? (
        <Card className="p-6">
          <PageError description="Couldn't load employees." action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
        </Card>
      ) : !data?.data.length ? (
        <Card className="p-6"><EmptyState icon={<UsersRound />} title={search ? "No matching employees" : "No employees yet"} /></Card>
      ) : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>Employee</TableHead><TableHead>Department</TableHead><TableHead>Designation</TableHead>
            {ATTENDANCE.map(([status, label]) => <TableHead key={status} className="text-center">{label}</TableHead>)}
            <TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {data.data.map((employee) => (
              <TableRow key={employee.id}>
                <TableCell className="font-medium">{employee.name}</TableCell>
                <TableCell>{employee.department || "—"}</TableCell>
                <TableCell>{employee.designation || "—"}</TableCell>
                {ATTENDANCE.map(([status, , variant]) => (
                  <TableCell key={status} className="text-center">
                    <Badge variant={variant} className="min-w-8 justify-center tabular-nums">{employee.attendance[status]}</Badge>
                  </TableCell>
                ))}
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <PayrollActionButton label="Pay" icon={Wallet} employee={employee} action="pay"
                      disabled={!permissions.canPay || employee.payrollStatus !== "APPROVED"} onClick={() => openPayroll(employee, "pay")} />
                    <PayrollActionButton label="View" icon={Eye} employee={employee} action="view" onClick={() => openPayroll(employee, "view")} />
                    <PayrollActionButton label="Download receipt" icon={Download} employee={employee} action="receipt" loading={downloading === employee.id}
                      disabled={downloading !== null || employee.payrollStatus !== "PAID"} onClick={() => void downloadReceipt(employee)} />
                    <PayrollActionButton label="Edit" icon={Pencil} employee={employee} action="edit"
                      disabled={!canEditPayroll(employee.payrollStatus, permissions)} onClick={() => openPayroll(employee, "edit")} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <TablePagination state={table} meta={data?.pagination} busy={isFetching} />
      {employeeId && (
        <EmployeePayroll key={`${employeeId}:${month}:${mode}`} organizationId={organizationId} employeeId={employeeId} month={month} mode={mode}
          onClose={() => setParams({ employee: null, action: null }, true)} {...permissions} />
      )}
    </div>
  );
}

function PayrollActionButton({ label, icon: Icon, employee, action, onClick, disabled, loading }: {
  label: string;
  icon: LucideIcon;
  employee: DirectoryEmployee;
  action: PayrollDialogMode | "receipt";
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <IconButton id={`payroll-action-${employee.id}-${action}`} label={`${label} for ${employee.name}`} tooltip={label}
      icon={<Icon aria-hidden="true" />} disabled={disabled} loading={loading} onClick={onClick} />
  );
}

function canEditPayroll(status: PayrollStatus | null, { canManage, canApprove }: PayrollPermissions) {
  if (status === "REVIEWED") return canManage || canApprove;
  return canManage && (status === null || status === "DRAFT");
}
