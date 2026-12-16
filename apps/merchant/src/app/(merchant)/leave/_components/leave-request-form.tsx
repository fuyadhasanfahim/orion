"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, ApiError } from "@orion/shared/api/client";
import { todayBusinessDate } from "@orion/shared/format-date";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { Input } from "@orion/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Textarea } from "@orion/ui/textarea";
import { LEAVE_TYPES, type EmployeeOption } from "./leave-data";

type Application = { employee: EmployeeOption } | { employees: EmployeeOption[] };

export function LeaveRequestForm({ application, onClose, onSaved }: {
  application: Application;
  onClose: () => void;
  onSaved: () => void;
}) {
  const options = "employees" in application ? application.employees : null;
  const [employeeId, setEmployeeId] = useState<string>();
  const [startDate, setStartDate] = useState(todayBusinessDate);
  const [endDate, setEndDate] = useState(todayBusinessDate);
  const [type, setType] = useState<keyof typeof LEAVE_TYPES | "">("");
  const [formError, setFormError] = useState("");
  const submit = useMutation({
    mutationFn: (details: { subject: string; description: string }) => api.post("/api/leave", {
      ...details, employeeId: options ? employeeId : undefined, startDate, endDate, type,
    }),
    onSuccess: onSaved,
  });

  function sendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submit.isPending) return;
    const form = new FormData(event.currentTarget);
    const subject = String(form.get("subject") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    setFormError("");
    submit.reset();
    if (options && !employeeId) return setFormError("Select an employee.");
    if (!type) return setFormError("Select a leave type.");
    if (!startDate || !endDate || endDate < startDate) return setFormError("Choose a valid start and end date.");
    if (!subject || !description) return setFormError("Enter a subject and a description.");
    submit.mutate({ subject, description });
  }

  const error = formError || (submit.error instanceof ApiError ? submit.error.message
    : submit.error ? "Couldn’t submit the leave request. Try again." : "");

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submit.isPending) onClose(); }}>
      <DialogContent showClose={!submit.isPending}>
        <DialogHeader>
          <DialogTitle>{options ? "Apply on behalf" : "Apply for leave"}</DialogTitle>
          <DialogDescription>{"employee" in application ? application.employee.name : "Submit a request for an employee."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={sendRequest}>
          <DialogBody className="space-y-4">
            {options && <FormField label="Employee" required>
              <Combobox value={employeeId} onChange={setEmployeeId} disabled={submit.isPending} clearable={false}
                placeholder="Select an employee" searchPlaceholder="Search employees"
                options={options.map(({ id, name, department }) => ({ value: id, label: name, description: department ?? undefined }))} />
            </FormField>}
            <Select value={type} onValueChange={(value) => setType(value as keyof typeof LEAVE_TYPES)} required disabled={submit.isPending}>
              <FormField label="Leave type" required><SelectTrigger>{type ? LEAVE_TYPES[type] : "Select a type"}</SelectTrigger></FormField>
              <SelectContent>
                {Object.entries(LEAVE_TYPES).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Start date" required>
                <Input type="date" required value={startDate} disabled={submit.isPending} onChange={(event) => {
                  const value = event.target.value;
                  setStartDate(value);
                  if (value > endDate) setEndDate(value);
                }} />
              </FormField>
              <FormField label="End date" required>
                <Input type="date" required value={endDate} min={startDate} disabled={submit.isPending}
                  onChange={(event) => setEndDate(event.target.value)} />
              </FormField>
            </div>
            <FormField label="Subject" required><Input name="subject" maxLength={120} required disabled={submit.isPending} /></FormField>
            <FormField label="Description" required><Textarea name="description" maxLength={2000} required disabled={submit.isPending} /></FormField>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button" disabled={submit.isPending}>Cancel</Button></DialogClose>
            <Button type="submit" loading={submit.isPending} loadingText="Submitting…">Submit request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
