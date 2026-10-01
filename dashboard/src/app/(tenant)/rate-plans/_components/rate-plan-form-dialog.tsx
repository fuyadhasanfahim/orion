"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Switch } from "@/components/ui/switch";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ROOM_TYPES_QUERY_KEY } from "@/app/(tenant)/room-types/_components/room-types-query";
import type { RoomTypeListItem } from "@/app/(tenant)/room-types/_components/types";
import { KIND_HINT, KIND_LABEL, RATE_PLANS_QUERY_KEY, WEEKDAYS, type RatePlan, type RatePlanKind } from "./types";

const ALL = "ALL";

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(100),
    kind: z.enum(["SEASONAL", "WEEKEND", "CORPORATE"]),
    roomTypeId: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    weekdays: z.array(z.number()),
    adjustment: z.enum(["PERCENT", "FIXED"]),
    value: z.string().trim().regex(/^-?\d+(\.\d{1,2})?$/, "Enter a number, e.g. 20 or -15"),
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "SEASONAL" && !v.startDate && !v.endDate) {
      ctx.addIssue({ code: "custom", message: "A season needs dates", path: ["startDate"] });
    }
    if (v.kind === "WEEKEND" && v.weekdays.length === 0) {
      ctx.addIssue({ code: "custom", message: "Pick at least one night", path: ["weekdays"] });
    }
    if (v.startDate && v.endDate && v.endDate < v.startDate) {
      ctx.addIssue({ code: "custom", message: "End date is before the start date", path: ["endDate"] });
    }
    const n = Number(v.value);
    if (v.adjustment === "PERCENT" && (n < -100 || n > 500)) {
      ctx.addIssue({ code: "custom", message: "Between -100 and 500", path: ["value"] });
    }
    if (v.adjustment === "FIXED" && n < 0) {
      ctx.addIssue({ code: "custom", message: "A price can't be negative", path: ["value"] });
    }
  });

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  name: "",
  kind: "WEEKEND",
  roomTypeId: ALL,
  startDate: "",
  endDate: "",
  weekdays: [5, 6],
  adjustment: "PERCENT",
  value: "",
  active: true,
};

export function RatePlanFormDialog({
  open,
  onOpenChange,
  plan,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create. */
  plan: RatePlan | null;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const kind = useWatch({ control, name: "kind" });
  const adjustment = useWatch({ control, name: "adjustment" });
  const startDate = useWatch({ control, name: "startDate" });

  const { data: roomTypesData } = useQuery({
    queryKey: ROOM_TYPES_QUERY_KEY,
    queryFn: () => api.get<{ roomTypes: RoomTypeListItem[] }>("/api/room-types"),
    enabled: open,
  });
  const roomTypes = roomTypesData?.roomTypes ?? [];

  React.useEffect(() => {
    if (!open) return;
    reset(
      plan
        ? {
            name: plan.name,
            kind: plan.kind,
            roomTypeId: plan.roomTypeId ?? ALL,
            startDate: plan.startDate ?? "",
            endDate: plan.endDate ?? "",
            weekdays: plan.weekdays,
            adjustment: plan.adjustment,
            value: String(Number(plan.value)),
            active: plan.active,
          }
        : EMPTY,
    );
  }, [open, plan, reset]);

  async function onSubmit(values: FormValues) {
    const body = {
      ...values,
      roomTypeId: values.roomTypeId === ALL ? null : values.roomTypeId,
      startDate: values.startDate || null,
      endDate: values.endDate || null,
    };
    try {
      if (plan) await api.patch(`/api/rate-plans/${plan.id}`, body);
      else await api.post("/api/rate-plans", body);
      toast.success(plan ? "Rate plan updated." : "Rate plan added.");
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: RATE_PLANS_QUERY_KEY });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the rate plan.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="default">
        <DialogHeader>
          <DialogTitle>{plan ? "Edit rate plan" : "Add rate plan"}</DialogTitle>
          <DialogDescription>
            Changes apply to new bookings and to nights added later — existing nights keep their price.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Name" error={errors.name?.message} required>
                <Input placeholder="Eid season" prefix={<Tags />} {...register("name")} />
              </FormField>
              <FormField label="Type" description={KIND_HINT[kind]} required>
                <Controller
                  control={control}
                  name="kind"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => field.onChange(v as RatePlanKind)}>
                      <SelectTrigger>{KIND_LABEL[field.value]}</SelectTrigger>
                      <SelectContent>
                        {(Object.keys(KIND_LABEL) as RatePlanKind[]).map((k) => (
                          <SelectItem key={k} value={k}>
                            {KIND_LABEL[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </div>

            <FormField label="Room type" required>
              <Controller
                control={control}
                name="roomTypeId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      {field.value === ALL
                        ? "All room types"
                        : (roomTypes.find((t) => t.id === field.value)?.name ?? "…")}
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All room types</SelectItem>
                      {roomTypes.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="From"
                error={errors.startDate?.message}
                required={kind === "SEASONAL"}
                optional={kind !== "SEASONAL"}
              >
                <Controller
                  control={control}
                  name="startDate"
                  render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
                />
              </FormField>
              <FormField label="To (inclusive)" error={errors.endDate?.message} optional={kind !== "SEASONAL"}>
                <Controller
                  control={control}
                  name="endDate"
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} minDate={startDate || undefined} />
                  )}
                />
              </FormField>
            </div>

            <FormField
              label="Nights of the week"
              description={kind === "WEEKEND" ? undefined : "Leave all off for every night."}
              error={errors.weekdays?.message}
              required={kind === "WEEKEND"}
            >
              <Controller
                control={control}
                name="weekdays"
                render={({ field }) => (
                  <div className="flex flex-wrap gap-1.5" role="group">
                    {WEEKDAYS.map((label, day) => {
                      const on = field.value.includes(day);
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            field.onChange(on ? field.value.filter((d) => d !== day) : [...field.value, day].sort())
                          }
                          className={cn(
                            "h-8 min-w-11 rounded-md border px-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            on
                              ? "border-accent bg-accent text-accent-foreground"
                              : "border-border bg-surface text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Price rule" required>
                <Controller
                  control={control}
                  name="adjustment"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        {field.value === "PERCENT" ? "Percent of base price" : "Fixed price per night"}
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PERCENT">Percent of base price</SelectItem>
                        <SelectItem value="FIXED">Fixed price per night</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField
                label={adjustment === "PERCENT" ? "Change (%)" : "Price (৳)"}
                description={adjustment === "PERCENT" ? "20 = 20% more, -15 = 15% off" : undefined}
                error={errors.value?.message}
                required
              >
                <Input inputMode="decimal" placeholder={adjustment === "PERCENT" ? "20" : "8000"} {...register("value")} />
              </FormField>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
              <span>
                <span className="font-medium text-foreground">Active</span>
                <span className="block text-xs text-muted-foreground">Turned-off plans price nothing.</span>
              </span>
              <Controller
                control={control}
                name="active"
                render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
              />
            </label>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
