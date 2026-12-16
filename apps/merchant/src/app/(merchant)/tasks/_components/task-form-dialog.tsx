"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Checkbox } from "@orion/ui/checkbox";
import { DatePicker } from "@orion/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Combobox } from "@orion/ui/combobox";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { ROOMS_QUERY_KEY } from "@/app/(merchant)/rooms/_components/rooms-query";
import type { RoomListItem } from "@/app/(merchant)/rooms/_components/types";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(merchant)/housekeeping/_components/housekeeping-query";
import {
  KIND_LABEL,
  PRIORITY_LABEL,
  TASKS_QUERY_KEY,
  type Assignee,
  type Task,
  type TaskKind,
  type TaskPriority,
} from "./types";

// Selects need a non-empty value for "none".
const NONE = "NONE";

const schema = z.object({
  kind: z.enum(["REPAIR", "CLEANING", "OTHER"]),
  title: z.string().trim().min(1, "Describe the task").max(200),
  description: z.string().trim().max(2000),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
  roomId: z.string(),
  assigneeId: z.string(),
  dueDate: z.string(),
  takeRoomOutOfService: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  kind: "REPAIR",
  title: "",
  description: "",
  priority: "NORMAL",
  roomId: NONE,
  assigneeId: NONE,
  dueDate: "",
  takeRoomOutOfService: false,
};

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  canManage,
  canViewRooms,
  userId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = report a new task. */
  task: Task | null;
  canManage: boolean;
  canViewRooms: boolean;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const [kind, roomId] = useWatch({ control, name: ["kind", "roomId"] });

  const { data: roomsData } = useQuery({
    queryKey: ROOMS_QUERY_KEY,
    queryFn: () => api.get<{ rooms: RoomListItem[] }>("/api/rooms"),
    enabled: open && canViewRooms,
  });
  const rooms = canViewRooms ? roomsData?.rooms ?? [] : [];
  const { data: assigneeData } = useQuery({
    queryKey: [...TASKS_QUERY_KEY, "assignees"],
    queryFn: () => api.get<{ assignees: Assignee[] }>("/api/tasks/assignees"),
    enabled: open,
  });
  // Without tasks.manage you can only take a task yourself.
  const assignees = (assigneeData?.assignees ?? []).filter((a) => canManage || a.id === userId);

  React.useEffect(() => {
    if (!open) return;
    reset(
      task
        ? {
            kind: task.kind,
            title: task.title,
            description: task.description ?? "",
            priority: task.priority,
            roomId: task.room?.id ?? NONE,
            assigneeId: task.assignee?.id ?? NONE,
            dueDate: task.dueDate ?? "",
            takeRoomOutOfService: false,
          }
        : EMPTY,
    );
  }, [open, task, reset]);

  async function onSubmit(values: FormValues) {
    const body = {
      kind: values.kind,
      title: values.title,
      description: values.description || (task ? null : undefined),
      priority: values.priority,
      roomId: values.roomId === NONE ? null : values.roomId,
      assigneeId: values.assigneeId === NONE ? null : values.assigneeId,
      dueDate: values.dueDate || null,
    };
    try {
      if (task) await api.patch(`/api/tasks/${task.id}`, body);
      else await api.post("/api/tasks", { ...body, takeRoomOutOfService: values.takeRoomOutOfService });
      toast.success(task ? "Task updated." : "Task reported.");
      onOpenChange(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: HOUSEKEEPING_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the task.");
    }
  }

  const room = rooms.find((candidate) => candidate.id === roomId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "Report a task"}</DialogTitle>
          <DialogDescription>A repair, a cleaning job, or anything else that needs doing.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Type" required>
                <Controller
                  control={control}
                  name="kind"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => field.onChange(v as TaskKind)}>
                      <SelectTrigger>{KIND_LABEL[field.value]}</SelectTrigger>
                      <SelectContent>
                        {(Object.keys(KIND_LABEL) as TaskKind[]).map((k) => (
                          <SelectItem key={k} value={k}>
                            {KIND_LABEL[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField label="Priority" required>
                <Controller
                  control={control}
                  name="priority"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => field.onChange(v as TaskPriority)}>
                      <SelectTrigger>{PRIORITY_LABEL[field.value]}</SelectTrigger>
                      <SelectContent>
                        {(Object.keys(PRIORITY_LABEL) as TaskPriority[]).map((p) => (
                          <SelectItem key={p} value={p}>
                            {PRIORITY_LABEL[p]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </div>
            <FormField label="What needs doing" error={errors.title?.message} required>
              <Input placeholder="AC not cooling" autoFocus {...register("title")} />
            </FormField>
            <FormField label="Details" optional>
              <Textarea rows={2} {...register("description")} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {canViewRooms && <Controller
                control={control}
                name="roomId"
                render={({ field, fieldState }) => (
                  <FormField label="Room" optional error={fieldState.error?.message}>
                    <Combobox
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value}
                      onChange={(value) => field.onChange(value ?? NONE)}
                      selectedLabel={task?.room && task.room.id === field.value && !room
                        ? `Room ${task.room.roomNumber}`
                        : undefined}
                      options={[
                        { value: NONE, label: "No room" },
                        ...rooms.map((option) => ({
                          value: option.id,
                          label: `Room ${option.roomNumber} · ${option.roomType.name}`,
                        })),
                      ]}
                      placeholder="Choose a room"
                      searchPlaceholder="Search by room number or type…"
                      clearable={false}
                      modal
                    />
                  </FormField>
                )}
              />}
              <Controller
                control={control}
                name="assigneeId"
                render={({ field, fieldState }) => (
                  <FormField label="Assign to" optional error={fieldState.error?.message}>
                    <Combobox
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value}
                      onChange={(value) => field.onChange(value ?? NONE)}
                      selectedLabel={task?.assignee?.id === field.value &&
                        !assignees.some((person) => person.id === field.value) ? task?.assignee?.name : undefined}
                      options={[
                        { value: NONE, label: "Unassigned" },
                        ...assignees.map((person) => ({
                          value: person.id,
                          label: person.id === userId ? `${person.name} (me)` : person.name,
                        })),
                      ]}
                      placeholder="Choose a staff member"
                      searchPlaceholder="Search staff…"
                      clearable={false}
                      modal
                    />
                  </FormField>
                )}
              />
              <FormField label="Due" optional>
                <Controller
                  control={control}
                  name="dueDate"
                  render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
                />
              </FormField>
            </div>
            {!task && kind === "REPAIR" && room && (
              <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2.5 text-sm">
                <Controller
                  control={control}
                  name="takeRoomOutOfService"
                  render={({ field }) => (
                    <Checkbox
                      className="mt-0.5"
                      checked={field.value}
                      onCheckedChange={(checked) => field.onChange(checked === true)}
                    />
                  )}
                />
                <span>
                  <span className="font-medium text-foreground">Take room {room.roomNumber} out of service</span>
                  <span className="block text-xs text-muted-foreground">
                    It can&rsquo;t be checked into until this task is closed; then it goes back to housekeeping as
                    Dirty.
                  </span>
                </span>
              </label>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              {task ? "Save" : "Report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
