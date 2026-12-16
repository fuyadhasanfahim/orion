"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CirclePlay, Pencil, Plus, RotateCcw, Wrench, X } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Switch } from "@orion/ui/switch";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Tabs, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { IconButton } from "@orion/ui/icon-button";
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
import { cn } from "@orion/shared/utils";
import { formatCalendarDate } from "@orion/shared/format-date";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import { ROOMS_QUERY_KEY } from "@/app/(merchant)/rooms/_components/rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(merchant)/housekeeping/_components/housekeeping-query";
import { TaskFormDialog } from "./task-form-dialog";
import {
  KIND_LABEL,
  PRIORITY_LABEL,
  PRIORITY_VARIANT,
  STATUS_LABEL,
  STATUS_VARIANT,
  TASKS_QUERY_KEY,
  type Task,
} from "./types";

type Step = "start" | "complete" | "cancel" | "reopen";

export function TasksPageClient({ access, userId }: { access: TenantContext["access"]; userId: string }) {
  const queryClient = useQueryClient();
  const canManage = can(access, "tasks.manage");
  const readOnly = access.mode === "PLATFORM_VIEW";
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const status = params.get("status");
  const filter = status === "closed" || status === "all" ? status : "open";
  const mine = params.get("mine") === "true";
  const [form, setForm] = React.useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [closing, setClosing] = React.useState<{ task: Task; step: "complete" | "cancel" } | null>(null);

  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...TASKS_QUERY_KEY, filter, mine, page, pageSize],
    queryFn: () => api.get<{ tasks: Task[]; pagination: PageMeta }>(
      `/api/tasks?${paginationQuery(page, pageSize)}&status=${filter}&mine=${mine}`,
    ),
    placeholderData: (previous) => previous,
  });
  const tasks = data?.tasks ?? [];

  async function step(task: Task, next: Step, resolution?: string) {
    try {
      await api.post(`/api/tasks/${task.id}/${next}`, resolution ? { resolution } : {});
      toast.success(
        { start: "Task started.", complete: "Task done.", cancel: "Task cancelled.", reopen: "Task reopened." }[next] +
          (task.roomOutOfService && (next === "complete" || next === "cancel")
            ? ` Room ${task.room?.roomNumber} is back with housekeeping.`
            : ""),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: HOUSEKEEPING_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update the task.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Maintenance &amp; Tasks</h1>
          <p className="text-sm text-muted-foreground">
            Repairs and housekeeping jobs. Anyone can report one; the person it&rsquo;s assigned to marks it done.
          </p>
        </div>
        {!readOnly && (
          <Button icon={<Plus />} onClick={() => setForm({ open: true, task: null })}>
            Report Task
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={filter} onValueChange={(value) => setFilters({ status: value === "open" ? null : value })}>
          <TabsList>
            <TabsTrigger value="open">Open</TabsTrigger>
            <TabsTrigger value="closed">Closed</TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
          </TabsList>
        </Tabs>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <Switch checked={mine} onCheckedChange={(checked) => setFilters({ mine: checked ? true : null })} />
          Assigned to me
        </label>
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load tasks."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : tasks.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Wrench />}
            title={filter === "open" ? "Nothing to do" : "No tasks here"}
            description={filter === "open" ? "No open repairs or jobs." : "Try another filter."}
          />
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Priority</TableHead>
              <TableHead>Task</TableHead>
              <TableHead>Room</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.map((task) => {
              const own = task.assignee?.id === userId;
              const canMove = !readOnly && (canManage || own);
              const open = task.status === "OPEN" || task.status === "IN_PROGRESS";
              return (
                <TableRow key={task.id} className={cn(!open && "opacity-70")}>
                  <TableCell>
                    <Badge variant={PRIORITY_VARIANT[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <p className="font-medium text-foreground">{task.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {KIND_LABEL[task.kind]}
                      {task.createdBy && ` · reported by ${task.createdBy.name}`}
                    </p>
                    {task.description && <p className="mt-0.5 text-xs text-muted-foreground">{task.description}</p>}
                    {task.resolution && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {task.status === "CANCELLED" ? "Why: " : "Done: "}
                        {task.resolution}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {task.room ? (
                      <span className="flex flex-col">
                        {task.room.roomNumber}
                        {task.roomOutOfService && <span className="text-xs text-destructive">Out of service</span>}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {task.assignee ? (own ? `${task.assignee.name} (me)` : task.assignee.name) : "—"}
                  </TableCell>
                  <TableCell className={cn(task.overdue && "font-medium text-destructive")}>
                    {task.dueDate ? formatCalendarDate(task.dueDate) : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[task.status]} dot>
                      {STATUS_LABEL[task.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {canMove && task.status === "OPEN" && (
                        <IconButton label="Start" icon={<CirclePlay />} onClick={() => step(task, "start")} />
                      )}
                      {canMove && open && (
                        <IconButton
                          label="Mark done"
                          icon={<Check />}
                          onClick={() => setClosing({ task, step: "complete" })}
                        />
                      )}
                      {!readOnly && canManage && open && (
                        <>
                          <IconButton label="Edit" icon={<Pencil />} onClick={() => setForm({ open: true, task })} />
                          <IconButton
                            label="Cancel task"
                            icon={<X />}
                            onClick={() => setClosing({ task, step: "cancel" })}
                          />
                        </>
                      )}
                      {!readOnly && canManage && !open && (
                        <IconButton label="Reopen" icon={<RotateCcw />} onClick={() => step(task, "reopen")} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />

      <TaskFormDialog
        open={form.open}
        task={form.task}
        canManage={canManage}
        canViewRooms={can(access, "rooms.view")}
        userId={userId}
        onOpenChange={(open) => setForm((prev) => ({ ...prev, open }))}
      />
      <CloseTaskDialog
        closing={closing}
        onOpenChange={(open) => !open && setClosing(null)}
        onConfirm={async (resolution) => {
          if (!closing) return;
          await step(closing.task, closing.step, resolution);
          setClosing(null);
        }}
      />
    </div>
  );
}

function CloseTaskDialog({
  closing,
  onOpenChange,
  onConfirm,
}: {
  closing: { task: Task; step: "complete" | "cancel" } | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (resolution: string) => Promise<void>;
}) {
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const done = closing?.step === "complete";

  return (
    <Dialog
      open={closing !== null}
      onOpenChange={(open) => {
        if (!open) setNote("");
        onOpenChange(open);
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{done ? "Mark task done" : "Cancel task"}</DialogTitle>
          <DialogDescription>
            {closing?.task.title}
            {closing?.task.roomOutOfService &&
              ` — room ${closing.task.room?.roomNumber} goes back in service as Dirty for housekeeping.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FormField label={done ? "What was done" : "Why"} optional>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Back
            </Button>
          </DialogClose>
          <Button
            variant={done ? "default" : "destructive"}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm(note.trim());
              setBusy(false);
              setNote("");
            }}
          >
            {done ? "Mark done" : "Cancel task"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
