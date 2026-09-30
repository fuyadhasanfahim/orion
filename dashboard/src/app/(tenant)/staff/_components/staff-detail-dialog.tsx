"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffDetailResponse } from "./types";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}

export function StaffDetailDialog({
  open,
  onOpenChange,
  staffId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string | null;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["staff", staffId],
    queryFn: () => api.get<StaffDetailResponse>(`/api/staff/${staffId}`),
    enabled: open && staffId !== null,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Staff details</DialogTitle>
          <DialogDescription>Team member profile.</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-6">
          {isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Name" value={data.name} />
              <Field label="Email" value={data.email} />
              <Field label="Role" value={<Badge>{TENANT_ROLE_LABEL[data.role]}</Badge>} />
            </dl>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
