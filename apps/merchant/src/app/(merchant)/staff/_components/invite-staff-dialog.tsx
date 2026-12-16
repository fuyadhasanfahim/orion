"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@orion/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { SearchInput } from "@orion/ui/search-input";
import { api } from "@orion/shared/api/client";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { EMPLOYEES_QUERY_KEY, type EmployeeListResponse, type EmployeeProfile } from "./employee-query";

export function InviteStaffDialog({ organizationId, canViewPayroll, onClose, onSelect, onCreate }: {
  organizationId: string;
  canViewPayroll: boolean;
  onClose: () => void;
  onSelect: (employee: EmployeeProfile) => void;
  onCreate: (search: string) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim();
  const debounced = useDebouncedValue(term, 300);
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: [...EMPLOYEES_QUERY_KEY, organizationId, "invite", canViewPayroll, debounced],
    queryFn: () => api.get<EmployeeListResponse>(`/api/employees?${new URLSearchParams({ search: debounced, pageSize: "10" })}`),
    enabled: debounced.length > 0 && term === debounced,
  });
  const employees = data?.data ?? [];

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite staff</DialogTitle>
          <DialogDescription>Find an existing employee or add someone new.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormField label="Search employees">
            <SearchInput maxLength={200} value={search} placeholder="Work email or mobile number" onChange={(event) => setSearch(event.target.value)} onClear={() => setSearch("")} />
          </FormField>
          {term && (
            <div aria-live="polite">
              {term !== debounced || isPending ? (
                <p className="text-sm text-muted-foreground">Searching…</p>
              ) : isError ? (
                <Button size="sm" variant="outline" onClick={() => refetch()}>Retry search</Button>
              ) : employees.length ? (
                <ul className="divide-y divide-border">
                  {employees.map((employee) => (
                    <li key={employee.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium">{employee.name}</p>
                        <p className="break-words text-xs text-muted-foreground">{employee.email ?? employee.mobile}</p>
                      </div>
                      {employee.accountStatus === "NONE" ? (
                        <Button size="sm" variant="outline" onClick={() => onSelect(employee)}>Select</Button>
                      ) : (
                        <span className="shrink-0 text-xs text-muted-foreground">{employee.accountStatus === "INVITED" ? "Pending" : "Has sign-in access"}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No matching employees.</p>}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => onCreate(term)}>Add new employee</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
