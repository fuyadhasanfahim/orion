"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@orion/shared/api/client";
import { todayBusinessDate } from "@orion/shared/format-date";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { DatePicker } from "@orion/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { PageError } from "@orion/ui/alert";
import { Skeleton } from "@orion/ui/skeleton";
import { toast } from "@orion/ui/toast";
import { ATTENDANCE_STATUS_LABEL, EMPLOYEES_QUERY_KEY, type AttendanceStatus, type EmployeeProfile } from "./employee-query";

const OPTIONS = Object.entries(ATTENDANCE_STATUS_LABEL).map(([value, label]) => ({ value: value as AttendanceStatus, label }));

export function AttendanceDialog({ employee, onClose }: { employee: EmployeeProfile; onClose: () => void }) {
  const [date, setDate] = useState(todayBusinessDate);
  const [selection, setSelection] = useState<AttendanceStatus>();
  const [submitting, setSubmitting] = useState(false);
  const path = `/api/employees/${encodeURIComponent(employee.id)}/attendance/${date}`;
  const key = ["attendance", employee.id, date];
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => api.get<{ status: AttendanceStatus | null; automatic: boolean; approvedLeave: boolean }>(path),
    refetchOnMount: "always",
  });
  const status = selection ?? data?.status ?? undefined;
  const future = date > todayBusinessDate();

  async function save(next: AttendanceStatus | null) {
    if (submitting || future || data?.approvedLeave) return;
    setSubmitting(true);
    try {
      const result = await api.put<{ status: AttendanceStatus | null }>(path, { status: next });
      queryClient.setQueryData(key, result);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attendance", "directory"] }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["own-check-in"] }),
      ]);
      toast.success(next ? "Attendance saved." : "Attendance cleared.");
      onClose();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't save attendance. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Attendance</DialogTitle>
          <DialogDescription>{employee.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); if (status) void save(status); }}>
          <DialogBody className="space-y-4">
            <FormField label="Date" error={future ? "Select today or an earlier date." : undefined} required>
              <DatePicker value={date} disabled={submitting} onChange={(value) => { setDate(value); setSelection(undefined); }} />
            </FormField>
            {isLoading ? <Skeleton className="h-9 w-full" /> : error ? (
              <PageError description="Couldn't load attendance." action={<Button type="button" variant="outline" onClick={() => refetch()}>Retry</Button>} />
            ) : (
              <FormField label="Status" description={data?.approvedLeave ? "This date is covered by approved leave."
                : data?.automatic ? "Automatically marked absent after the day ended." : undefined} required>
                <Combobox
                  value={status}
                  options={[...OPTIONS]}
                  placeholder="Select a status"
                  disabled={submitting || future || data?.approvedLeave}
                  clearable={false}
                  onChange={(value) => setSelection(OPTIONS.find((option) => option.value === value)?.value)}
                />
              </FormField>
            )}
          </DialogBody>
          <DialogFooter>
            {data?.status && !data.automatic && !data.approvedLeave && <Button type="button" variant="ghost" disabled={submitting || future} className="sm:mr-auto" onClick={() => save(null)}>Clear entry</Button>}
            <DialogClose asChild><Button type="button" variant="outline" disabled={submitting}>Cancel</Button></DialogClose>
            <Button type="submit" disabled={!data || Boolean(error) || future || !status || data.approvedLeave} loading={submitting}>Save attendance</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
