"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@orion/ui/button";
import { Checkbox } from "@orion/ui/checkbox";
import { DatePicker } from "@orion/ui/date-picker";
import { Combobox } from "@orion/ui/combobox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { EmailInput, Input } from "@orion/ui/input";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { todayBusinessDate } from "@orion/shared/format-date";
import { INVITATIONS_QUERY_KEY } from "../../invitations/_components/invitations-query";
import { STATS_QUERY_KEY } from "../../_components/page-stats";
import { EMPLOYEES_QUERY_KEY, EMPLOYMENT_STATUS_LABEL, type EmployeeProfile } from "./employee-query";
import { INVITABLE_ROLES, INVITABLE_ROLE_OPTIONS } from "./staff-role";
import { departmentOptions, designationOptions } from "./hotel-job-options";

const STATUS_OPTIONS = Object.entries(EMPLOYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label }));

const schema = z.object({
  name: z.string().trim().max(120),
  email: z.string().trim().max(254),
  department: z.string().trim().max(100),
  designation: z.string().trim().max(100),
  mobile: z.string().trim().max(24),
  baseSalary: z.string().trim(),
  effectiveDate: z.string(),
  employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]),
  requireCheckIn: z.boolean(),
  invite: z.boolean(),
  role: z.enum(INVITABLE_ROLES),
});

type FormValues = z.infer<typeof schema>;

export function EmployeeProfileDialog({ employee, inviteOnly = false, startWithInvite = false, initialEmail, initialMobile, canInvite, canManageSalary, onClose }: {
  employee?: EmployeeProfile;
  inviteOnly?: boolean;
  startWithInvite?: boolean;
  initialEmail?: string;
  initialMobile?: string;
  canInvite: boolean;
  canManageSalary: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [createdId, setCreatedId] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const isNew = !employee;
  const showSalaryInput = isNew || (inviteOnly ? !employee.hasSalary : canManageSalary);

  const { register, control, handleSubmit, setError, formState: { dirtyFields, errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: employee?.name ?? "",
      email: employee?.email ?? initialEmail ?? "",
      department: employee?.department ?? "",
      designation: employee?.designation ?? "",
      mobile: employee?.mobile ?? initialMobile ?? "",
      baseSalary: showSalaryInput ? employee?.salary?.baseSalary ?? "" : "",
      effectiveDate: employee?.salary?.effectiveDate ?? todayBusinessDate(),
      employmentStatus: employee?.employmentStatus ?? "ACTIVE",
      requireCheckIn: employee?.requireCheckIn ?? false,
      invite: inviteOnly || startWithInvite,
      role: "RECEPTIONIST",
    },
  });
  const [inviteSelected, department] = useWatch({ control, name: ["invite", "department"] });
  const sendInvite = canInvite && inviteSelected;

  async function save({ baseSalary, effectiveDate, role, requireCheckIn, ...values }: FormValues, submitInvite: boolean) {
    const { name, email, mobile, department, designation, employmentStatus } = values;
    const profile = { name, email, mobile, department, designation, employmentStatus };
    const shouldInvite = canInvite && submitInvite;
    setSaveError(undefined);
    const writeSalary = showSalaryInput && (isNew || inviteOnly || dirtyFields.baseSalary || dirtyFields.effectiveDate);
    let invalid = false;
    function fieldError(field: keyof FormValues, message: string) {
      setError(field, { message }, { shouldFocus: !invalid });
      invalid = true;
    }

    if (!inviteOnly && !createdId) {
      if (!values.name) fieldError("name", "Enter the employee's name.");
      if ((isNew || values.mobile) && (!/^[+\d\s()-]+$/.test(values.mobile) || !/^(?:0|880)1[3-9]\d{8}$/.test(values.mobile.replace(/\D/g, "")))) {
        fieldError("mobile", "Enter a valid Bangladeshi mobile number.");
      }
      if (isNew && !values.department) fieldError("department", "Enter a department.");
      if (isNew && !values.designation) fieldError("designation", "Enter a designation.");
    }
    if ((shouldInvite || values.email) && !z.email().safeParse(values.email).success) {
      fieldError("email", "Enter a valid work email.");
    }
    if (writeSalary && !createdId) {
      if (!z.iso.date().safeParse(effectiveDate).success || effectiveDate < "1000-01-01") fieldError("effectiveDate", "Enter a valid effective date.");
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(baseSalary) || Number(baseSalary) === 0) {
        fieldError("baseSalary", "Enter a base salary greater than zero, with up to two decimal places.");
      }
    }
    if (invalid) return;

    const salary = writeSalary ? { baseSalary, effectiveDate } : undefined;
    let id = employee?.id ?? createdId;
    try {
      if (!id) {
        const created = await api.post<{ id: string }>("/api/employees", { ...profile, requireCheckIn: shouldInvite && requireCheckIn, salary });
        id = created.id;
        setCreatedId(id);
      } else if (!inviteOnly && !createdId) {
        await api.patch(`/api/employees/${id}`, { ...profile, requireCheckIn, salary });
      }

      if (shouldInvite) {
        await api.post(`/api/employees/${id}/invitations`, { email: values.email, role, requireCheckIn, ...(inviteOnly ? { salary } : {}) });
      }

      toast.success(shouldInvite ? "Invitation sent." : isNew ? "Employee added." : "Employee saved.");
      onClose();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Try again.";
      setSaveError(isNew && id ? `Employee saved. Invitation could not be sent. ${message}` : message);
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["payroll"] }),
        queryClient.invalidateQueries({ queryKey: ["own-check-in"] }),
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
      ]);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
      <DialogContent size={inviteOnly ? "sm" : "lg"}>
        <DialogHeader>
          <DialogTitle>{inviteOnly ? `Invite ${employee?.name}` : isNew ? "Add employee" : "Edit employee"}</DialogTitle>
          <DialogDescription>
            {inviteOnly ? "Choose the email and role for this employee’s sign-in." : "Enter the employee’s details."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((values, event) => {
          const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter;
          return save(values, inviteOnly || submitter?.getAttribute("value") === "invite");
        })} noValidate>
          <DialogBody>
            <fieldset disabled={isSubmitting} className={inviteOnly ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
              {!inviteOnly && (
                <FormField label="Full name" error={errors.name?.message} required>
                  <Input required readOnly={!!createdId} maxLength={120} {...register("name")} />
                </FormField>
              )}
              <FormField label="Work email" error={errors.email?.message} required={sendInvite} optional={!sendInvite}>
                <EmailInput required={sendInvite} maxLength={254} {...register("email")} />
              </FormField>
              {!inviteOnly && (
                <>
                  <FormField label="Mobile number" error={errors.mobile?.message} required={isNew}>
                    <Input required={isNew} readOnly={!!createdId} type="tel" autoComplete="tel" maxLength={24} {...register("mobile")} />
                  </FormField>
                  <Controller name="department" control={control} render={({ field }) => (
                    <FormField label="Department" error={errors.department?.message} required={isNew}>
                      <Combobox {...field} options={departmentOptions(field.value)} placeholder="Choose department"
                        disabled={isSubmitting || !!createdId} onChange={(value) => field.onChange(value ?? "")} />
                    </FormField>
                  )} />
                  <Controller name="designation" control={control} render={({ field }) => (
                    <FormField label="Designation" error={errors.designation?.message} required={isNew}>
                      <Combobox {...field} options={designationOptions(department, field.value)} placeholder="Choose designation"
                        disabled={isSubmitting || !!createdId} onChange={(value) => field.onChange(value ?? "")} />
                    </FormField>
                  )} />
                </>
              )}
              {showSalaryInput && (
                <>
                  <Controller name="effectiveDate" control={control} render={({ field }) => (
                    <FormField label="Effective date" error={errors.effectiveDate?.message} required={isNew || inviteOnly}>
                      <DatePicker value={field.value} onChange={field.onChange} minDate="1000-01-01" disabled={isSubmitting || !!createdId} />
                    </FormField>
                  )} />
                  <FormField label="Base salary (৳)" error={errors.baseSalary?.message} required={isNew || inviteOnly}>
                    <Input required={isNew || inviteOnly} readOnly={!!createdId} inputMode="decimal" maxLength={13} {...register("baseSalary")} />
                  </FormField>
                </>
              )}
              {inviteOnly && employee?.salary && (
                <p className="text-sm">Base salary <strong className="ml-1 tabular-nums">৳{employee.salary.baseSalary}</strong></p>
              )}
              {isNew && canInvite && !startWithInvite && (
                <Controller
                  name="invite"
                  control={control}
                  render={({ field }) => (
                    <label className="flex items-center gap-2 text-sm sm:col-span-2">
                      <Checkbox checked={field.value} disabled={!!createdId} onCheckedChange={(checked) => field.onChange(checked === true)} />
                      Send a sign-in invitation
                    </label>
                  )}
                />
              )}
              {sendInvite && (
                <Controller name="role" control={control} render={({ field }) => (
                  <FormField label="Role" required>
                    <Combobox {...field} options={INVITABLE_ROLE_OPTIONS} clearable={false} />
                  </FormField>
                )} />
              )}
              {(sendInvite || (employee && employee.accountStatus !== "NONE")) && (
                <Controller name="requireCheckIn" control={control} render={({ field }) => (
                  <label className="flex items-start gap-2 text-sm sm:col-span-2">
                    <Checkbox className="mt-0.5" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    <span>
                      Require daily check-in
                      <span className="block text-xs text-muted-foreground">The employee signs in and checks in. A missed day counts as absent.</span>
                    </span>
                  </label>
                )} />
              )}
              {!inviteOnly && (
                <Controller name="employmentStatus" control={control} render={({ field }) => (
                  <FormField label="Employee status" required>
                    <Combobox {...field} disabled={!!createdId} options={STATUS_OPTIONS} clearable={false} />
                  </FormField>
                )} />
              )}
            </fieldset>
            {saveError && <p role="alert" className="mt-4 text-sm text-destructive">{saveError}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={isSubmitting}>{createdId ? "Close" : "Cancel"}</Button></DialogClose>
            {!inviteOnly && !createdId && (
              <Button type="submit" value="save" disabled={isSubmitting} variant={sendInvite ? "outline" : "default"}>
                {isNew ? "Add" : "Save"}
              </Button>
            )}
            {(sendInvite || createdId) && (
              <Button type="submit" value="invite" loading={isSubmitting} loadingText="Saving…">
                {inviteOnly || createdId ? "Send invitation" : "Add and invite"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
