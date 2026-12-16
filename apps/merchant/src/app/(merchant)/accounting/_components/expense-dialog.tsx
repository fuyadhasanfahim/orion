"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiError } from "@orion/shared/api/client";
import { todayBusinessDate } from "@orion/shared/format-date";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { DatePicker } from "@orion/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { Input } from "@orion/ui/input";
import { toast } from "@orion/ui/toast";
import { EXPENSE_CATEGORIES, type Expense } from "./accounting-types";

const schema = z.object({
  paidOn: z.string().min(1, "Select a payment date.").refine((date) => date <= todayBusinessDate(), "The payment date cannot be in the future."),
  category: z.enum(["SUPPLIES", "UTILITIES", "MAINTENANCE", "RENT", "OTHER"], { message: "Select an expense category." }),
  amount: z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount with up to two decimal places.")
    .refine((value) => Number(value) > 0, "Enter an amount greater than zero."),
  description: z.string().trim().min(1, "Enter a description.").max(160),
  reference: z.string().trim().max(120),
});

const CATEGORIES = Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }));

export function ExpenseDialog({ requestId, paidOn, onClose, onSaved }: {
  requestId: string;
  paidOn: string;
  onClose: () => void;
  onSaved: (expense: Expense) => Promise<void>;
}) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { paidOn, description: "", amount: "", reference: "" },
  });

  async function save(values: z.infer<typeof schema>) {
    setSubmitError(null);
    try {
      const expense = await api.post<Expense>("/api/accounting/expenses", { ...values, requestId });
      await onSaved(expense);
      toast.success("Expense recorded.");
      onClose();
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : "Couldn't record the expense. Please try again.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Record expense</DialogTitle>
          <DialogDescription>Record an operating expense the hotel has already paid.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(save)} noValidate>
          <DialogBody>
            {submitError && <p role="alert" className="mb-4 text-sm text-destructive">{submitError}</p>}
            <fieldset disabled={isSubmitting} className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="paidOn"
                render={({ field }) => (
                  <FormField label="Paid on" error={errors.paidOn?.message} required>
                    <DatePicker value={field.value} onChange={field.onChange} disabled={isSubmitting} />
                  </FormField>
                )}
              />
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <FormField label="Category" error={errors.category?.message} required>
                    <Combobox {...field} options={CATEGORIES} clearable={false} disabled={isSubmitting} />
                  </FormField>
                )}
              />
              <FormField label="Description" error={errors.description?.message} required>
                <Input maxLength={160} {...register("description")} />
              </FormField>
              <FormField label="Amount (৳)" error={errors.amount?.message} required>
                <Input inputMode="decimal" maxLength={13} {...register("amount")} />
              </FormField>
              <FormField label="Reference" error={errors.reference?.message} optional>
                <Input maxLength={120} {...register("reference")} />
              </FormField>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={isSubmitting}>Cancel</Button></DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Recording…">Record expense</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
