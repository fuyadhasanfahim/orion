"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, RotateCcw, ShieldCheck, UserCog, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, PageError } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { TENANT_ROLE_LABEL } from "@/app/(tenant)/staff/_components/staff-role";
import type { StaffListResponse, TenantRole } from "@/app/(tenant)/staff/_components/types";

// Mirrors server/src/modules/permissions/permissions.service.ts.
interface CatalogEntry {
  key: string;
  group: string;
  label: string;
  description: string;
  requires: string[];
}

interface RolePermissions {
  role: TenantRole;
  editable: boolean;
  permissions: Record<string, { granted: boolean; isDefault: boolean }>;
}

interface Overview {
  catalog: CatalogEntry[];
  roles: RolePermissions[];
}

interface MemberPermissions {
  member: { userId: string; name: string; email: string; role: TenantRole };
  editable: boolean;
  fromRole: string[];
  overrides: Record<string, boolean>;
  effective: string[];
}

const OVERVIEW_KEY = ["permissions", "overview"] as const;
const memberKey = (userId: string) => ["permissions", "member", userId] as const;

type Draft = Record<string, Record<string, boolean>>; // role → key → granted

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

/** Turning a permission off also turns off everything that requires it. */
function withDependents(catalog: CatalogEntry[], row: Record<string, boolean>, key: string, value: boolean) {
  const next = { ...row, [key]: value };
  if (!value) {
    for (const entry of catalog) if (entry.requires.includes(key)) next[entry.key] = false;
  }
  return next;
}

export function PermissionsPanel() {
  return (
    <div className="space-y-6">
      <Alert variant="info" title="How permissions work">
        Each role starts with sensible defaults. Change them per role below, or give one staff member an exception.
        The owner always has every permission. Changes apply the next time a staff member loads a page.
      </Alert>
      <RoleMatrix />
      <MemberExceptions />
    </div>
  );
}

// ─── Role matrix ────────────────────────────────────────────────────────────

function RoleMatrix() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: () => api.get<Overview>("/api/permissions"),
  });
  // Only the user's unsaved edits live in state; the draft is derived.
  const [edits, setEdits] = React.useState<Draft>({});
  const [saving, setSaving] = React.useState(false);

  const saved = React.useMemo<Draft>(() => {
    if (!data) return {};
    return Object.fromEntries(
      data.roles.map((r) => [r.role, Object.fromEntries(Object.entries(r.permissions).map(([k, v]) => [k, v.granted]))]),
    );
  }, [data]);

  const draft = React.useMemo<Draft>(
    () => Object.fromEntries(Object.entries(saved).map(([role, row]) => [role, { ...row, ...edits[role] }])),
    [saved, edits],
  );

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

  const changedRoles = data.roles.filter(
    (r) => r.editable && data.catalog.some((c) => draft[r.role]?.[c.key] !== saved[r.role]?.[c.key]),
  );
  const changeCount = data.roles.reduce(
    (n, r) => n + data.catalog.filter((c) => draft[r.role]?.[c.key] !== saved[r.role]?.[c.key]).length,
    0,
  );
  const groups = [...new Set(data.catalog.map((c) => c.group))];

  function toggle(role: TenantRole, key: string, value: boolean) {
    setEdits((e) => ({ ...e, [role]: withDependents(data!.catalog, draft[role] ?? {}, key, value) }));
  }

  async function save() {
    setSaving(true);
    try {
      for (const r of changedRoles) {
        await api.put(`/api/permissions/roles/${r.role}`, { permissions: draft[r.role] });
      }
      await queryClient.invalidateQueries({ queryKey: ["permissions"] });
      setEdits({});
      toast.success("Permissions saved.");
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save permissions."));
    } finally {
      setSaving(false);
    }
  }

  async function reset(role: TenantRole) {
    try {
      await api.post(`/api/permissions/roles/${role}/reset`);
      await queryClient.invalidateQueries({ queryKey: ["permissions"] });
      toast.success(`${TENANT_ROLE_LABEL[role]} reset to defaults.`);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't reset this role."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-accent" /> Role permissions
        </CardTitle>
        <CardDescription>What each role can do in this hotel. A dot marks a change from the default.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-64">Permission</TableHead>
              {data.roles.map((r) => {
                const customised = Object.values(r.permissions).some((p) => !p.isDefault);
                return (
                  <TableHead key={r.role} className="text-center">
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="flex items-center gap-1">
                        {!r.editable && <Lock className="size-3" />}
                        {TENANT_ROLE_LABEL[r.role]}
                      </span>
                      {customised && (
                        <button
                          type="button"
                          onClick={() => reset(r.role)}
                          className="flex items-center gap-0.5 text-[10px] font-medium normal-case text-accent hover:underline"
                        >
                          <RotateCcw className="size-2.5" /> Reset
                        </button>
                      )}
                    </div>
                  </TableHead>
                );
              })}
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
                      <TableCell>
                        <p className="font-medium text-foreground">{entry.label}</p>
                        <p className="text-xs text-muted-foreground">{entry.description}</p>
                      </TableCell>
                      {data.roles.map((r) => {
                        const value = draft[r.role]?.[entry.key] ?? false;
                        const missing = entry.requires.find((req) => !draft[r.role]?.[req]);
                        const missingLabel = data.catalog.find((c) => c.key === missing)?.label;
                        const changed = value !== saved[r.role]?.[entry.key];
                        const nonDefault = !r.permissions[entry.key]?.isDefault;
                        const box = (
                          <span className="relative inline-flex">
                            <Checkbox
                              checked={value}
                              disabled={!r.editable || Boolean(missing)}
                              onCheckedChange={(next) => toggle(r.role, entry.key, next === true)}
                              aria-label={`${entry.label} for ${TENANT_ROLE_LABEL[r.role]}`}
                            />
                            {(changed || nonDefault) && (
                              <span
                                className={cn(
                                  "absolute -top-1 -right-1 size-1.5 rounded-full",
                                  changed ? "bg-warning" : "bg-accent",
                                )}
                                aria-hidden="true"
                              />
                            )}
                          </span>
                        );
                        return (
                          <TableCell key={r.role} className="text-center">
                            {!r.editable ? (
                              <SimpleTooltip label="The owner always has every permission">{box}</SimpleTooltip>
                            ) : missing ? (
                              <SimpleTooltip label={`Needs “${missingLabel}” first`}>{box}</SimpleTooltip>
                            ) : (
                              box
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>

        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 transition-opacity",
            changeCount === 0 && "pointer-events-none opacity-50",
          )}
        >
          <p className="text-sm text-muted-foreground">
            {changeCount === 0 ? "No unsaved changes" : `${changeCount} unsaved change${changeCount === 1 ? "" : "s"}`}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" disabled={changeCount === 0 || saving} onClick={() => setEdits({})}>
              Discard
            </Button>
            <Button disabled={changeCount === 0} loading={saving} loadingText="Saving…" onClick={save}>
              Save changes
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Per-member exceptions ──────────────────────────────────────────────────

type Choice = "inherit" | "allow" | "deny";

function MemberExceptions() {
  const [userId, setUserId] = React.useState<string>("");
  const { data: staff } = useQuery({
    queryKey: ["staff", "all-for-permissions"],
    queryFn: () => api.get<StaffListResponse>("/api/staff?page=1&pageSize=100"),
  });
  const selected = staff?.data.find((s) => s.id === userId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCog className="size-4 text-accent" /> Staff exceptions
        </CardTitle>
        <CardDescription>
          Give one person more or less than their role — e.g. let a senior receptionist void payments.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-w-sm">
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger>
              {selected ? `${selected.name} · ${TENANT_ROLE_LABEL[selected.role]}` : "Choose a staff member"}
            </SelectTrigger>
            <SelectContent>
              {(staff?.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} · {TENANT_ROLE_LABEL[s.role]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {userId !== "" && <MemberEditor key={userId} userId={userId} />}
      </CardContent>
    </Card>
  );
}

function MemberEditor({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [edits, setEdits] = React.useState<Record<string, Choice>>({});
  const [saving, setSaving] = React.useState(false);

  const { data: catalog } = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: () => api.get<Overview>("/api/permissions"),
    select: (d) => d.catalog,
  });
  const { data: member, isLoading } = useQuery({
    queryKey: memberKey(userId),
    queryFn: () => api.get<MemberPermissions>(`/api/permissions/members/${userId}`),
  });

  if (isLoading || !member || !catalog) return <Skeleton className="h-64 w-full" />;
  if (!member.editable) {
    return (
      <Alert variant="info" title={`${member.member.name} is the owner`}>
        The owner always has every permission.
      </Alert>
    );
  }

  const savedChoice = (key: string): Choice =>
    member.overrides[key] === undefined ? "inherit" : member.overrides[key] ? "allow" : "deny";
  const choiceOf = (key: string) => edits[key] ?? savedChoice(key);
  const dirty = catalog.some((c) => choiceOf(c.key) !== savedChoice(c.key));

  async function save() {
    setSaving(true);
    try {
      const overrides = Object.fromEntries(
        catalog!.map((c) => [c.key, choiceOf(c.key) === "inherit" ? null : choiceOf(c.key) === "allow"]),
      );
      const next = await api.put<MemberPermissions>(`/api/permissions/members/${userId}`, { overrides });
      queryClient.setQueryData(memberKey(userId), next);
      setEdits({});
      toast.success("Exceptions saved.");
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save exceptions."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="divide-y divide-border rounded-lg border border-border">
        {catalog.map((entry) => {
          const choice = choiceOf(entry.key);
          const roleGives = member.fromRole.includes(entry.key);
          const effective = member.effective.includes(entry.key);
          return (
            <div key={entry.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  {entry.label}
                  {effective ? <Badge variant="success">Has access</Badge> : <Badge variant="neutral">No access</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">{entry.description}</p>
              </div>
              <div
                role="radiogroup"
                aria-label={entry.label}
                className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5"
              >
                {(
                  [
                    ["inherit", `Role (${roleGives ? "yes" : "no"})`, null],
                    ["allow", "Allow", Check],
                    ["deny", "Deny", X],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={choice === value}
                    onClick={() => setEdits((e) => ({ ...e, [entry.key]: value }))}
                    className={cn(
                      "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      choice === value
                        ? value === "allow"
                          ? "bg-success/15 text-success"
                          : value === "deny"
                            ? "bg-destructive/15 text-destructive"
                            : "bg-surface text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {Icon && <Icon className="size-3" />}
                    {label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={!dirty || saving} onClick={() => setEdits({})}>
          Discard
        </Button>
        <Button disabled={!dirty} loading={saving} loadingText="Saving…" onClick={save}>
          Save exceptions
        </Button>
      </div>
    </>
  );
}
