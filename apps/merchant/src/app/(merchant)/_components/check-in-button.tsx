"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";
import { api, ApiError } from "@orion/shared/api/client";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { toast } from "@orion/ui/toast";
import { ATTENDANCE_STATUS_LABEL, EMPLOYEES_QUERY_KEY, type AttendanceStatus } from "../staff/_components/employee-query";

type CheckIn = { required: boolean; status: AttendanceStatus | null };

export function CheckInButton({ organizationId, userId }: { organizationId: string; userId: string }) {
  const client = useQueryClient();
  const key = ["own-check-in", organizationId, userId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => api.get<CheckIn>("/api/tenant/check-in"),
    refetchInterval: 60_000,
  });
  const checkIn = useMutation({
    mutationFn: () => api.post<CheckIn>("/api/tenant/check-in"),
    onSuccess: async (result) => {
      client.setQueryData(key, result);
      await Promise.all([
        client.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
        client.invalidateQueries({ queryKey: ["attendance"] }),
        client.invalidateQueries({ queryKey: ["payroll"] }),
      ]);
      if (result.status === "PRESENT") toast.success("Checked in for today.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn’t check in. Try again."),
  });

  if (!data?.required) return null;
  if (data.status) {
    return <Badge variant={data.status === "PRESENT" ? "success" : "neutral"}>{ATTENDANCE_STATUS_LABEL[data.status]}</Badge>;
  }

  return <Button type="button" size="sm" variant="outline" icon={<CalendarCheck />} loading={checkIn.isPending} onClick={() => checkIn.mutate()}>Check in</Button>;
}
