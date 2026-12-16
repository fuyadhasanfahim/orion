"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MailPlus, Pencil, UserPlus, UsersRound } from "lucide-react";
import { PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { IconButton } from "@orion/ui/icon-button";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { EmptyState } from "@orion/ui/empty-state";
import { SearchInput } from "@orion/ui/search-input";
import { Skeleton } from "@orion/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { api } from "@orion/shared/api/client";
import { ATTENDANCE_STATUS_LABEL, EMPLOYEES_QUERY_KEY, EMPLOYMENT_STATUS_LABEL, type EmployeeListResponse, type EmployeeProfile } from "./employee-query";
import { EmployeeProfileDialog } from "./employee-profile-dialog";
import { StaffMemberActions, type StaffManageContext } from "./staff-member-actions";
import { TENANT_ROLE_LABEL } from "./staff-role";
import { AttendanceDialog } from "./attendance-dialog";

const ACCOUNT_STATUS_LABEL = { LINKED: "Can sign in", INVITED: "Invitation pending", NONE: "No sign-in access" } as const;

export function EmployeeDirectory({ organizationId, canInvite, canViewPayroll, canManageSalary, manage }: {
  organizationId: string;
  canInvite: boolean;
  canViewPayroll: boolean;
  manage: StaffManageContext;
  canManageSalary: boolean;
}) {
  const [editing, setEditing] = useState<EmployeeProfile | "new" | null>(null);
  const [inviting, setInviting] = useState<EmployeeProfile | null>(null);
  const [attendance, setAttendance] = useState<EmployeeProfile | null>(null);
  const table = useTablePagination();
  const { params, page, pageSize, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const debouncedSearch = useDebouncedValue(search, 400);

  const { data, isLoading, isError, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: [...EMPLOYEES_QUERY_KEY, organizationId, { search: debouncedSearch, page, pageSize, canViewPayroll }],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (debouncedSearch) query.set("search", debouncedSearch);
      return api.get<EmployeeListResponse>(`/api/employees?${query}`);
    },
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 sm:justify-between">
        <SearchInput
          value={search}
          maxLength={200}
          onChange={(event) => setFilters({ search: event.target.value }, true)}
          onClear={() => setFilters({ search: null })}
          placeholder="Search name, email or mobile…"
          className="w-full sm:max-w-sm"
          loading={isFetching && !isLoading}
        />
        <Button icon={<UserPlus />} onClick={() => setEditing("new")}>Add employee</Button>
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError description="Couldn't load employees." action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
        </Card>
      ) : !data?.data.length ? (
        <Card className="p-6">
          <EmptyState icon={<UsersRound />} title={search ? "No matching employees" : "No employees yet"} />
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Designation</TableHead>
              <TableHead>Sign-in access</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((employee) => (
              <TableRow key={employee.id}>
                <TableCell>
                  <div className="font-medium">{employee.name}</div>
                  {employee.email && <div className="text-xs text-muted-foreground">{employee.email}</div>}
                </TableCell>
                <TableCell>{employee.department || "—"}</TableCell>
                <TableCell>{employee.designation || "—"}</TableCell>
                <TableCell>{employee.account ? TENANT_ROLE_LABEL[employee.account.role] : ACCOUNT_STATUS_LABEL[employee.accountStatus]}</TableCell>
                <TableCell>
                  <button type="button" className="rounded-full focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label={`Manage attendance for ${employee.name}`} onClick={() => setAttendance(employee)}>
                    <Badge variant={employee.attendanceStatus === "PRESENT" ? "success" : employee.attendanceStatus === "ABSENT" ? "destructive" : "neutral"}>
                      {employee.attendanceStatus ? ATTENDANCE_STATUS_LABEL[employee.attendanceStatus]
                        : employee.employmentStatus !== "ACTIVE" ? EMPLOYMENT_STATUS_LABEL[employee.employmentStatus]
                        : employee.requireCheckIn && employee.account ? "Awaiting check-in" : "Unrecorded"}
                    </Badge>
                  </button>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <IconButton label={`Edit profile for ${employee.name}`} tooltip="Edit profile" icon={<Pencil />} onClick={() => setEditing(employee)} />
                    {canInvite && employee.accountStatus === "NONE" && (
                      <IconButton label={`Invite ${employee.name}`} tooltip="Invite" icon={<MailPlus />} onClick={() => setInviting(employee)} />
                    )}
                    {employee.account && <StaffMemberActions member={{ ...employee.account, name: employee.name }} manage={manage} />}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />

      {editing && <EmployeeProfileDialog employee={editing === "new" ? undefined : editing} canInvite={canInvite} canManageSalary={canManageSalary} onClose={() => setEditing(null)} />}
      {inviting && <EmployeeProfileDialog employee={inviting} canInvite={canInvite} canManageSalary={canManageSalary} inviteOnly onClose={() => setInviting(null)} />}
      {attendance && <AttendanceDialog employee={attendance} onClose={() => setAttendance(null)} />}
    </div>
  );
}
