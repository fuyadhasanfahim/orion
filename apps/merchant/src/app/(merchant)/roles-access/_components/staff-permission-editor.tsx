import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Search, ShieldCheck, UserCog } from "lucide-react";
import { Alert, PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Combobox } from "@orion/ui/combobox";
import { Input } from "@orion/ui/input";
import { useUrlFilters } from "@orion/ui/pagination";
import { Skeleton } from "@orion/ui/skeleton";
import { toast } from "@orion/ui/toast";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { TENANT_ROLE_LABEL } from "@/app/(merchant)/staff/_components/staff-role";
import type { StaffDetailResponse, StaffListResponse, TenantRole } from "@/app/(merchant)/staff/_components/types";
import { previewAccess, previewOverrides, withPermissionChange, type Changes, type Grants, type Overview } from "./permission-preview";
import { PermissionReview } from "./permission-review";

interface MemberPermissions {
  member: { userId: string; name: string; email: string; role: TenantRole };
  editable: boolean;
  fromRole: string[];
  overrides: Grants;
  effective: string[];
}

type StaffSetting = "inherit" | "allow" | "deny";

const STAFF_SETTINGS = [
  ["inherit", "Follow role"],
  ["allow", "Allow"],
  ["deny", "Deny"],
] as const satisfies readonly (readonly [StaffSetting, string])[];

const memberKey = (userId: string) => ["permissions", "member", userId] as const;

function settingOf(override: boolean | undefined): StaffSetting {
  return override === undefined ? "inherit" : override ? "allow" : "deny";
}

function sourceOf(key: string, overrides: Grants, access: ReturnType<typeof previewAccess>) {
  const decision = overrides[key];
  if (decision !== undefined) return decision ? "Staff allow" : "Staff deny";
  const roots = access.requiredBy.get(key) ?? [];
  if (!access.direct.has(key) && roots.length && roots.every((root) => overrides[root] === true)) {
    return "Required by staff override";
  }
  return "From role";
}

export function StaffPermissionEditor({ overview, active }: { overview: Overview; active: boolean }) {
  const filters = useUrlFilters();
  const userId = filters.params.get("member") ?? "";
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Partial<Record<string, Changes>>>({});
  const term = search.trim().slice(0, 200);
  const debounced = useDebouncedValue(term, 300);
  const staff = useQuery({
    queryKey: ["staff", "permissions-options", debounced],
    queryFn: () => api.get<StaffListResponse>(`/api/staff?${new URLSearchParams({ search: debounced, pageSize: "20" })}`),
    enabled: active && term === debounced,
  });
  const visibleStaff = term === debounced ? staff.data?.data ?? [] : [];
  const cachedSelection = staff.data?.data.find((member) => member.id === userId);
  const { data: selected } = useQuery({
    queryKey: ["staff", "permissions-option", userId],
    queryFn: () => api.get<StaffDetailResponse>(`/api/staff/${encodeURIComponent(userId)}`),
    enabled: active && Boolean(userId) && !cachedSelection,
  });

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">Choose a staff member</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Review role access and make exceptions for one person.</p>
        </div>
        <div className="w-full min-w-0 sm:w-72">
          <Combobox
            aria-label="Choose a staff member"
            value={userId}
            selectedLabel={(cachedSelection ?? selected)?.name}
            onChange={(member) => filters.setParams({ member: member ?? null })}
            onSearchChange={setSearch}
            searching={term !== debounced || staff.isFetching}
            options={visibleStaff.map((member) => ({
              value: member.id,
              label: member.name,
              description: [
                TENANT_ROLE_LABEL[member.role],
                member.email,
                Object.keys(drafts[member.id] ?? {}).length > 0 && "Unsaved changes",
              ].filter(Boolean).join(" · "),
            }))}
            placeholder="Select staff member"
            searchPlaceholder="Search by name or email…"
            emptyText={staff.isError ? "Couldn't load staff. Try searching again." : "No matching staff members."}
          />
        </div>
      </Card>

      {userId && (
        <MemberEditor
          key={userId}
          userId={userId}
          overview={overview}
          active={active}
          edits={drafts[userId] ?? {}}
          updateEdits={(update) => setDrafts((previous) => ({
            ...previous,
            [userId]: update(previous[userId] ?? {}),
          }))}
        />
      )}
    </div>
  );
}

function MemberEditor({ userId, overview, active, edits, updateEdits }: {
  userId: string;
  overview: Overview;
  active: boolean;
  edits: Changes;
  updateEdits: (update: (previous: Changes) => Changes) => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [overridesOnly, setOverridesOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const { catalog, roles } = overview;
  const { data: member, isPending, isError, refetch } = useQuery({
    queryKey: memberKey(userId),
    queryFn: () => api.get<MemberPermissions>(`/api/permissions/members/${encodeURIComponent(userId)}`),
    enabled: active,
  });

  if (isError) {
    return (
      <Card className="p-4">
        <PageError description="Couldn't load staff permissions." action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
      </Card>
    );
  }
  if (isPending || !member) return <Skeleton className="h-64 w-full" />;
  if (!member.editable) {
    return (
      <Alert variant="info" title={`${member.member.name} · Owner`}>
        The owner always has every permission. Staff overrides are read only for this account.
      </Alert>
    );
  }

  const { name, role } = member.member;
  const roleOverrides = roles.find((entry) => entry.role === role)?.overrides ?? {};
  const draft = previewOverrides(catalog, member.overrides, edits);
  const access = previewAccess(catalog, role, roleOverrides, draft);
  const savedAccess = previewAccess(catalog, role, roleOverrides, member.overrides);
  const labels = new Map(catalog.map(({ key, label }) => [key, label]));
  const query = search.trim().toLowerCase();
  const groups = [...new Set(catalog.map((entry) => entry.group))];
  const rows = catalog.map((entry) => {
    const { key } = entry;
    const override = draft[key];
    const allowed = access.effective.has(key);
    const roleAllows = member.fromRole.includes(key);
    const source = sourceOf(key, draft, access);
    const blocked = access.blockedBy.get(key) ?? [];
    const settingChanged = override !== member.overrides[key];
    const accessChanged = allowed !== member.effective.includes(key);
    const sourceChanged = source !== sourceOf(key, member.overrides, savedAccess);
    const contributors = access.requiredBy.get(key) ?? [];
    const reason = !allowed && blocked.length
      ? `Blocked by ${blocked.map((dependency) => labels.get(dependency)).join(", ")}`
      : source === "Required by staff override"
        ? `Included by ${contributors.map((permission) => labels.get(permission)).join(", ")}`
        : "";
    const relation = reason || (entry.requires.length > 0
      ? `Requires ${entry.requires.map((dependency) => labels.get(dependency)).join(", ")}`
      : "");
    const changed = settingChanged || accessChanged || sourceChanged;
    const detail = [
      accessChanged ? (allowed ? "Will be allowed" : "Will turn off") : "Access stays the same",
      settingChanged && (override === undefined ? "Staff override removed" : source),
      reason || (sourceChanged && !settingChanged && (source === "From role" ? "Will follow role" : source)),
    ].filter(Boolean).join(" · ");
    return { entry, override, allowed, roleAllows, source, relation, changed, settingChanged, detail };
  });
  const changes = rows.filter((row) => row.changed);
  const dirty = changes.some((row) => row.settingChanged);
  const visible = rows.filter(({ entry, override }) =>
    (!overridesOnly || override !== undefined || member.overrides[entry.key] !== undefined) &&
    `${entry.label} ${entry.group} ${entry.description}`.toLowerCase().includes(query),
  );
  const overrideCount = Object.keys(draft).length;

  function changeChoice(key: string, choice: StaffSetting) {
    if (!member) return;
    const value = choice === "inherit" ? null : choice === "allow";
    updateEdits((previous) => {
      const next = withPermissionChange(catalog, previous, key, value);
      const withoutChange = { ...next };
      delete withoutChange[key];
      const preview = previewOverrides(catalog, member.overrides, withoutChange);
      if ((preview[key] ?? null) === value) {
        const current = previewAccess(catalog, member.member.role, roleOverrides, preview);
        if (value !== true || current.effective.has(key)) return withoutChange;
      }
      return next;
    });
  }

  async function save() {
    if (!dirty) return;
    setSaving(true);
    try {
      const next = await api.put<MemberPermissions>(`/api/permissions/members/${encodeURIComponent(userId)}`, { overrides: edits });
      queryClient.setQueryData(memberKey(userId), next);
      updateEdits(() => ({}));
      toast.success(`Permissions saved for ${name}.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save staff permissions.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="staff-access-heading" className="min-w-0 space-y-4">
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="staff-access-heading" className="min-w-0 break-words text-lg font-semibold tracking-tight text-foreground">{name}</h2>
          <Badge variant="neutral">{TENANT_ROLE_LABEL[role]}</Badge>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground sm:text-sm">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="size-4" />
            {access.effective.size} of {catalog.length} allowed{dirty ? " in draft" : ""}
          </span>
          <span className="inline-flex items-center gap-2">
            <UserCog aria-hidden="true" className="size-4" />
            {overrideCount} staff {overrideCount === 1 ? "override" : "overrides"}
          </span>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Filter permissions" className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface-muted p-1">
          <Button variant={overridesOnly ? "ghost" : "secondary"} size="sm" aria-pressed={!overridesOnly} onClick={() => setOverridesOnly(false)}>
            All permissions
          </Button>
          <Button variant={overridesOnly ? "secondary" : "ghost"} size="sm" aria-pressed={overridesOnly} onClick={() => setOverridesOnly(true)}>
            Staff overrides
          </Button>
        </div>
        <Input
          type="search"
          aria-label="Search staff permissions"
          placeholder="Search permissions…"
          prefix={<Search aria-hidden="true" />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-h-10 w-full sm:w-56"
        />
      </div>

      {groups.map((group) => {
        const entries = rows.filter(({ entry }) => entry.group === group);
        const shown = visible.filter(({ entry }) => entry.group === group);
        if (!shown.length) return null;
        return (
          <Card key={group} className="divide-y divide-border">
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-t-xl bg-surface-muted px-4 py-2.5 sm:px-5">
              <h3 className="text-sm font-semibold text-foreground">{group}</h3>
              <span className="text-xs text-muted-foreground">{entries.filter((row) => row.allowed).length} of {entries.length} allowed</span>
            </div>
            {shown.map(({ entry, override, allowed, roleAllows, source, relation, changed }) => (
              <div key={entry.key} className="grid gap-2.5 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_14rem] lg:items-start lg:gap-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-medium text-foreground">{entry.label}</p>
                    {changed && <Badge variant="warning">Pending</Badge>}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{entry.description}</p>
                  {relation && (
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                      <Link2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-accent" /> {relation}
                    </p>
                  )}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge variant={allowed ? "success" : "neutral"}>{allowed ? "Has access" : "No access"}</Badge>
                    <span className="text-xs font-medium text-foreground">{source}</span>
                  </div>
                  {(source !== "From role" || roleAllows !== allowed) && (
                    <p className="text-xs text-muted-foreground">{roleAllows ? "Role alone allows access" : "Role alone gives no access"}</p>
                  )}
                  <div role="group" aria-label={entry.label} className="grid w-full max-w-64 grid-cols-[1.4fr_1fr_1fr] gap-1 rounded-lg border border-border bg-surface-muted p-1">
                    {STAFF_SETTINGS.map(([choice, label]) => (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={choice === settingOf(override)}
                        disabled={saving}
                        onClick={() => changeChoice(entry.key, choice)}
                        className={cn(
                          "min-h-9 rounded-md px-1.5 text-xs font-medium outline-none scroll-my-32 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                          choice === settingOf(override)
                            ? choice === "allow"
                              ? "bg-success/15 text-success"
                              : choice === "deny"
                                ? "bg-destructive/15 text-destructive"
                                : "bg-surface-elevated text-foreground shadow-sm"
                            : "text-muted-foreground hover:bg-surface hover:text-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </Card>
        );
      })}
      {!visible.length && (
        <Card className="flex flex-wrap items-center gap-2 p-4 text-sm text-muted-foreground">
          {query ? "No permissions match your search." : "This staff member has no permission overrides."}
          {(query || overridesOnly) && (
            <Button variant="ghost" size="sm" onClick={() => {
              setSearch("");
              setOverridesOnly(false);
            }}>Show all permissions</Button>
          )}
        </Card>
      )}

      {dirty && (
        <PermissionReview
          subject={name}
          changes={changes.map(({ entry, detail, allowed }) => ({ key: entry.key, label: entry.label, detail, allowed }))}
          saving={saving}
          onDiscard={() => updateEdits(() => ({}))}
          onSave={save}
        />
      )}
    </section>
  );
}
