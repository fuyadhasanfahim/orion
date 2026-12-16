"use client";

import { TablePagination, useClientPagination, useUrlFilters } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Columns3, ListChecks, Lock, Minus, RotateCcw, ShieldCheck, UserCog, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Switch } from "@orion/ui/switch";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Combobox } from "@orion/ui/combobox";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { TENANT_ROLE_LABEL } from "@/app/(merchant)/staff/_components/staff-role";
import type { StaffDetailResponse, StaffListResponse, TenantRole } from "@/app/(merchant)/staff/_components/types";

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
  memberCount: number;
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

// ─── Role permissions ───────────────────────────────────────────────────────

// One line on what each role is for, shown in the role list.
const ROLE_BLURB: Record<TenantRole, string> = {
  OWNER: "Full access, always",
  ADMIN: "Runs the hotel day to day",
  MANAGER: "Supervises front desk and rooms",
  RECEPTIONIST: "Bookings, check-in/out, payments",
  HOUSEKEEPER: "Cleans and readies rooms",
  ACCOUNTANT: "Billing and reports",
  MAINTENANCE: "Repairs and upkeep",
};

function RoleMatrix() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: () => api.get<Overview>("/api/permissions"),
  });
  // Only the user's unsaved edits live in state; the draft is derived.
  const [edits, setEdits] = React.useState<Draft>({});
  const filters = useUrlFilters();
  const selectedRole = data?.roles.find((item) => item.role === filters.params.get("role"))?.role ?? "RECEPTIONIST";
  const view = filters.params.get("view") === "compare" ? "compare" : "role";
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

  const isChanged = (role: string, key: string) => draft[role]?.[key] !== saved[role]?.[key];
  const changedRoles = data.roles.filter((r) => r.editable && data.catalog.some((c) => isChanged(r.role, c.key)));
  const changeCount = data.roles.reduce((n, r) => n + data.catalog.filter((c) => isChanged(r.role, c.key)).length, 0);
  const groups = [...new Set(data.catalog.map((c) => c.group))];
  const role = data.roles.find((r) => r.role === selectedRole)!;
  const grantedCount = (r: TenantRole) => data.catalog.filter((c) => draft[r]?.[c.key]).length;

  function toggle(r: TenantRole, key: string, value: boolean) {
    setEdits((e) => ({ ...e, [r]: withDependents(data!.catalog, draft[r] ?? {}, key, value) }));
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

  async function reset(r: TenantRole) {
    try {
      await api.post(`/api/permissions/roles/${r}/reset`);
      setEdits((e) => {
        const next = { ...e };
        delete next[r];
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ["permissions"] });
      toast.success(`${TENANT_ROLE_LABEL[r]} reset to defaults.`);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't reset this role."));
    }
  }

  const customised = Object.values(role.permissions).some((p) => !p.isDefault);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-accent" /> Role permissions
          </CardTitle>
          <CardDescription>Pick a role to see and change what it can do.</CardDescription>
        </div>
        <div role="radiogroup" aria-label="View" className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
          {(
            [
              ["role", "By role", ListChecks],
              ["compare", "Compare roles", Columns3],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={view === value}
              onClick={() => filters.setParams({ view: value === "compare" ? "compare" : null })}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                view === value ? "bg-tab-active text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {view === "role" ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_1fr]">
            <Combobox
              aria-label="Role"
              value={selectedRole}
              onChange={(value) => { if (value) filters.setParams({ role: value }); }}
              options={data.roles.map((entry) => ({
                value: entry.role,
                label: TENANT_ROLE_LABEL[entry.role],
                description: [
                  ROLE_BLURB[entry.role],
                  `${grantedCount(entry.role)}/${data.catalog.length} permissions`,
                  `${entry.memberCount} staff`,
                  !entry.editable && "Locked",
                  data.catalog.some((permission) => isChanged(entry.role, permission.key)) && "Unsaved changes",
                ].filter(Boolean).join(" · "),
              }))}
              searchPlaceholder="Search roles…"
              clearable={false}
            />

            {/* Selected role */}
            <div className="space-y-4 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-foreground">{TENANT_ROLE_LABEL[role.role]}</p>
                  <p className="text-sm text-muted-foreground">
                    {role.memberCount === 0
                      ? "Nobody has this role yet."
                      : `${role.memberCount} staff member${role.memberCount === 1 ? "" : "s"}`}{" "}
                    · {grantedCount(role.role)} of {data.catalog.length} permissions
                  </p>
                </div>
                {role.editable && customised && (
                  <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={() => reset(role.role)}>
                    Reset to defaults
                  </Button>
                )}
              </div>
              {!role.editable && (
                <Alert variant="info" title="The owner always has every permission">
                  This keeps the hotel from ever being locked out of its own settings.
                </Alert>
              )}

              {groups.map((group) => (
                <section key={group} className="space-y-1">
                  <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>
                  <div className="divide-y divide-border rounded-lg border border-border">
                    {data.catalog
                      .filter((c) => c.group === group)
                      .map((entry) => {
                        const value = draft[role.role]?.[entry.key] ?? false;
                        const missing = entry.requires.find((req) => !draft[role.role]?.[req]);
                        const missingLabel = data.catalog.find((c) => c.key === missing)?.label;
                        const changed = isChanged(role.role, entry.key);
                        const custom = !role.permissions[entry.key]?.isDefault;
                        const id = `perm-${role.role}-${entry.key}`;
                        return (
                          <div key={entry.key} className="flex items-center justify-between gap-4 px-3 py-2.5">
                            <label htmlFor={id} className="min-w-0 cursor-pointer">
                              <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                                {entry.label}
                                {changed ? (
                                  <Badge variant="warning">Unsaved</Badge>
                                ) : custom ? (
                                  <Badge variant="info">Custom</Badge>
                                ) : null}
                              </span>
                              <span className="block text-xs text-muted-foreground">{entry.description}</span>
                              {missing && role.editable && (
                                <span className="mt-0.5 flex items-center gap-1 text-xs text-warning">
                                  <Lock className="size-3" /> Turn on “{missingLabel}” first
                                </span>
                              )}
                            </label>
                            <Switch
                              id={id}
                              checked={value}
                              disabled={!role.editable || Boolean(missing)}
                              onCheckedChange={(next) => toggle(role.role, entry.key, next === true)}
                            />
                          </div>
                        );
                      })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        ) : (
          <CompareTable data={data} draft={draft} isChanged={isChanged} />
        )}

        {/* Save bar — sticks to the bottom while there are unsaved edits. */}
        {changeCount > 0 && (
          <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-surface-elevated px-4 py-3 shadow-lg">
            <p className="text-sm text-foreground">
              {changeCount} unsaved change{changeCount === 1 ? "" : "s"} across{" "}
              {changedRoles.map((r) => TENANT_ROLE_LABEL[r.role]).join(", ")}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" disabled={saving} onClick={() => setEdits({})}>
                Discard
              </Button>
              <Button loading={saving} loadingText="Saving…" onClick={save}>
                Save changes
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Read-only overview of every role side by side. */
function CompareTable({
  data,
  draft,
  isChanged,
}: {
  data: Overview;
  draft: Draft;
  isChanged: (role: string, key: string) => boolean;
}) {
  const table = useClientPagination(data.catalog, "permission");
  const groups = [...new Set(table.rows.map((c) => c.group))];
  return (
    <>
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
              {table.rows
                .filter((c) => c.group === group)
                .map((entry) => (
                  <TableRow key={entry.key}>
                    <TableCell className="font-medium text-foreground">{entry.label}</TableCell>
                    {data.roles.map((r) => {
                      const on = draft[r.role]?.[entry.key];
                      return (
                        <TableCell key={r.role} className="text-center">
                          <span
                            className={cn(
                              "inline-flex size-6 items-center justify-center rounded-full",
                              on ? "bg-success/15 text-success" : "text-muted-foreground/40",
                              isChanged(r.role, entry.key) && "ring-2 ring-warning/60",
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
      <TablePagination state={table} meta={table.meta} />
    </>
  );
}

// ─── Per-member exceptions ──────────────────────────────────────────────────

type Choice = "inherit" | "allow" | "deny";

function MemberExceptions() {
  const filters = useUrlFilters();
  const userId = filters.params.get("member") ?? "";
  const [search, setSearch] = React.useState("");
  const term = search.trim().slice(0, 200);
  const debounced = useDebouncedValue(term, 300);
  const staff = useQuery({
    queryKey: ["staff", "permissions-options", debounced],
    queryFn: () => api.get<StaffListResponse>(`/api/staff?${new URLSearchParams({ search: debounced, pageSize: "20" })}`),
    enabled: term === debounced,
  });
  const visibleStaff = term === debounced ? staff.data?.data ?? [] : [];
  const cachedSelection = staff.data?.data.find((member) => member.id === userId);
  const { data: member } = useQuery({
    queryKey: ["staff", "permissions-option", userId],
    queryFn: () => api.get<StaffDetailResponse>(`/api/staff/${encodeURIComponent(userId)}`),
    enabled: Boolean(userId) && !cachedSelection,
  });
  const selected = cachedSelection ?? member;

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
          <Combobox
            aria-label="Staff member"
            value={userId}
            selectedLabel={selected?.name}
            onChange={(member) => filters.setParams({ member: member ?? null })}
            onSearchChange={setSearch}
            searching={term !== debounced || staff.isFetching}
            options={visibleStaff.map((member) => ({
              value: member.id,
              label: member.name,
              description: `${TENANT_ROLE_LABEL[member.role]} · ${member.email}`,
            }))}
            placeholder="Choose a staff member"
            searchPlaceholder="Search by name or email…"
            emptyText={staff.isError ? "Couldn't load staff. Try searching again." : "No matching staff members."}
          />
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
