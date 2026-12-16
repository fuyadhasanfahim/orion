"use client";

import { useUrlFilters } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Columns3, ListChecks, Minus, UserCog } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Skeleton } from "@orion/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { PageError } from "@orion/ui/alert";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { TENANT_ROLE_LABEL } from "@/app/(merchant)/staff/_components/staff-role";
import type { TenantRole } from "@/app/(merchant)/staff/_components/types";
import { RolePermissionEditor } from "./role-permission-editor";
import { StaffPermissionEditor } from "./staff-permission-editor";
import {
  previewAccess, previewRoleOverrides, withPermissionChange,
  type Changes, type Overview, type RolePermissions,
} from "./permission-preview";

const OVERVIEW_KEY = ["permissions", "overview"] as const;
const VIEW_TAB_CLASS = "gap-1 px-2 text-xs max-[379px]:[&_svg]:hidden sm:gap-2 sm:px-3 sm:text-sm";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

export function PermissionsPanel() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: () => api.get<Overview>("/api/permissions"),
    staleTime: 0,
  });
  const [drafts, setDrafts] = React.useState<Partial<Record<TenantRole, Changes>>>({});
  const filters = useUrlFilters();
  const selectedRole = data?.roles.find((item) => item.role === filters.params.get("role"))?.role ?? "RECEPTIONIST";
  const viewParam = filters.params.get("view");
  const view = viewParam === "compare" || viewParam === "staff" ? viewParam : "role";
  const [saving, setSaving] = React.useState(false);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (isError || !data) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load permissions."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const catalog = data.catalog;
  const role = data.roles.find((entry) => entry.role === selectedRole)!;
  const overridesByRole = new Map(data.roles.map((entry) => [
    entry.role,
    previewRoleOverrides(catalog, entry, drafts[entry.role] ?? {}),
  ]));
  const accessByRole = Object.fromEntries(data.roles.map((entry) => [
    entry.role,
    previewAccess(catalog, entry.role, overridesByRole.get(entry.role) ?? entry.overrides),
  ])) as Record<TenantRole, ReturnType<typeof previewAccess>>;
  const isChanged = (entry: RolePermissions, key: string) =>
    accessByRole[entry.role].effective.has(key) !== entry.permissions[key]?.granted;
  const isOverrideChanged = (entry: RolePermissions, key: string) =>
    overridesByRole.get(entry.role)?.[key] !== entry.overrides[key];
  const edited = new Set(data.roles
    .filter((entry) => catalog.some(({ key }) => isOverrideChanged(entry, key)))
    .map((entry) => entry.role));
  const usingDefaults = Object.keys(overridesByRole.get(role.role) ?? {}).length === 0;
  const pendingKeys = new Set(catalog.filter((entry) =>
    isChanged(role, entry.key) || isOverrideChanged(role, entry.key),
  ).map((entry) => entry.key));

  function toggle(entry: RolePermissions, key: string, value: boolean) {
    setDrafts((previous) => {
      const changes = withPermissionChange(catalog, previous[entry.role] ?? {}, key, value);
      delete changes[key];
      const remaining = previewAccess(catalog, entry.role, previewRoleOverrides(catalog, entry, changes));
      if (remaining.effective.has(key) !== value) changes[key] = value;
      return { ...previous, [entry.role]: changes };
    });
  }

  function discard(roleKey: TenantRole) {
    setDrafts((previous) => {
      const next = { ...previous };
      delete next[roleKey];
      return next;
    });
  }

  function updateCachedRole(updated: RolePermissions) {
    queryClient.setQueryData<Overview>(OVERVIEW_KEY, (current) => current && ({
      ...current,
      roles: current.roles.map((entry) => entry.role === updated.role ? updated : entry),
    }));
    discard(updated.role);
  }

  async function save() {
    const permissions = drafts[role.role];
    if (!permissions || !edited.has(role.role)) return;
    setSaving(true);
    try {
      const updated = await api.put<RolePermissions>(`/api/permissions/roles/${role.role}`, { permissions });
      updateCachedRole(updated);
      await queryClient.invalidateQueries({ queryKey: ["permissions"] });
      toast.success(`${TENANT_ROLE_LABEL[role.role]} permissions saved.`);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save permissions."));
    } finally {
      setSaving(false);
    }
  }

  function resetToDefault() {
    if (Object.keys(role.overrides).length === 0) {
      discard(role.role);
      return "Unsaved changes cleared. Default permissions are already saved.";
    }
    const permissions = Object.fromEntries(Object.keys(role.overrides).map((key) => [key, null]));
    setDrafts((previous) => ({ ...previous, [role.role]: permissions }));
    return "Defaults loaded. Save changes to apply them.";
  }

  return (
    <Tabs value={view} onValueChange={(next) => filters.setParams({ view: next === "role" ? null : next })} className="space-y-4">
      <TabsList aria-label="Roles and permissions">
        <TabsTrigger value="role" className={VIEW_TAB_CLASS}><ListChecks /> By role</TabsTrigger>
        <TabsTrigger value="staff" className={VIEW_TAB_CLASS}><UserCog /> By staff</TabsTrigger>
        <TabsTrigger value="compare" className={VIEW_TAB_CLASS}><Columns3 /> Compare roles</TabsTrigger>
      </TabsList>

      <TabsContent value="role">
        <RolePermissionEditor
          catalog={catalog}
          roles={data.roles}
          role={role}
          effective={accessByRole[role.role].effective}
          allowedCount={(value) => accessByRole[value].effective.size}
          edited={edited}
          pendingKeys={pendingKeys}
          saving={saving}
          usingDefaults={usingDefaults}
          onSelect={(value) => filters.setParams({ role: value })}
          onToggle={(key, value) => toggle(role, key, value)}
          onReset={resetToDefault}
          onDiscard={() => discard(role.role)}
          onSave={save}
        />
      </TabsContent>

      <TabsContent value="staff" forceMount className="data-[state=inactive]:hidden">
        <StaffPermissionEditor overview={data} active={view === "staff"} />
      </TabsContent>

      <TabsContent value="compare">
        <Card>
          <CardHeader>
            <CardTitle>Compare roles</CardTitle>
            <CardDescription>See which permissions each role grants.</CardDescription>
          </CardHeader>
          <CardContent>
            <CompareTable data={data} accessByRole={accessByRole} isChanged={isChanged} />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}

/** Read-only overview of every role side by side. */
function CompareTable({
  data,
  accessByRole,
  isChanged,
}: {
  data: Overview;
  accessByRole: Record<TenantRole, ReturnType<typeof previewAccess>>;
  isChanged: (role: RolePermissions, key: string) => boolean;
}) {
  const groups = [...new Set(data.catalog.map((entry) => entry.group))];
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="min-w-56">Permission</TableHead>
          {data.roles.map((r) => (
            <TableHead key={r.role} className="text-center">
              {TENANT_ROLE_LABEL[r.role]}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((group) => (
          <React.Fragment key={group}>
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={data.roles.length + 1}
                className="bg-muted/40 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
              >
                {group}
              </TableCell>
            </TableRow>
            {data.catalog
              .filter((c) => c.group === group)
              .map((entry) => (
                <TableRow key={entry.key}>
                  <TableCell className="font-medium text-foreground">{entry.label}</TableCell>
                  {data.roles.map((r) => {
                    const on = accessByRole[r.role].effective.has(entry.key);
                    return (
                      <TableCell key={r.role} className="text-center">
                        <span
                          className={cn(
                            "inline-flex size-6 items-center justify-center rounded-full",
                            on ? "bg-success/15 text-success" : "text-muted-foreground/40",
                            isChanged(r, entry.key) && "ring-2 ring-warning/60",
                          )}
                          aria-label={on ? "Allowed" : "Not allowed"}
                        >
                          {on ? <Check className="size-3.5" /> : <Minus className="size-3.5" />}
                        </span>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
          </React.Fragment>
        ))}
      </TableBody>
    </Table>
  );
}
