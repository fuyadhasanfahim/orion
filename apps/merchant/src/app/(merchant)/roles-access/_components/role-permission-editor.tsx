import { useState } from "react";
import { Check, Link2, Lock, RotateCcw, Search, ShieldCheck, UsersRound } from "lucide-react";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Combobox } from "@orion/ui/combobox";
import { Input } from "@orion/ui/input";
import { Switch } from "@orion/ui/switch";
import { cn } from "@orion/shared/utils";
import { TENANT_ROLE_LABEL } from "@/app/(merchant)/staff/_components/staff-role";
import type { TenantRole } from "@/app/(merchant)/staff/_components/types";
import type { CatalogEntry, RolePermissions } from "./permission-preview";
import { PermissionReview } from "./permission-review";

const ROLE_DESCRIPTION: Record<TenantRole, string> = {
  OWNER: "Full access to the hotel.",
  ADMIN: "Runs the hotel day to day.",
  MANAGER: "Supervises front desk and room operations.",
  RECEPTIONIST: "Handles bookings, check-in, check-out and payments.",
  HOUSEKEEPER: "Cleans and prepares rooms.",
  ACCOUNTANT: "Handles billing and reports.",
  MAINTENANCE: "Handles repairs and upkeep.",
};

interface RolePermissionEditorProps {
  catalog: CatalogEntry[];
  roles: RolePermissions[];
  role: RolePermissions;
  effective: ReadonlySet<string>;
  allowedCount: (role: TenantRole) => number;
  edited: ReadonlySet<TenantRole>;
  pendingKeys: ReadonlySet<string>;
  saving: boolean;
  usingDefaults: boolean;
  onSelect: (role: TenantRole) => void;
  onToggle: (key: string, allowed: boolean) => void;
  onReset: () => string;
  onDiscard: () => void;
  onSave: () => void;
}

export function RolePermissionEditor({
  catalog, roles, role, effective, allowedCount, edited, pendingKeys, saving, usingDefaults,
  onSelect, onToggle, onReset, onDiscard, onSave,
}: RolePermissionEditorProps) {
  const [search, setSearch] = useState("");
  const [resetNotice, setResetNotice] = useState<{ role: TenantRole; message: string }>();
  const roleLabel = TENANT_ROLE_LABEL[role.role];
  const notice = resetNotice?.role === role.role ? resetNotice.message : "";
  const query = search.trim().toLowerCase();
  const groups = [...new Set(catalog.map((entry) => entry.group))];
  const changes = catalog.filter((entry) => pendingKeys.has(entry.key));
  const hasDraft = edited.has(role.role);
  const countLabel = (key: TenantRole) => `${allowedCount(key)} of ${catalog.length} allowed`;
  const matches = (entry: CatalogEntry) =>
    `${entry.label} ${entry.group} ${entry.description}`.toLowerCase().includes(query);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[13.5rem_minmax(0,1fr)] xl:gap-6">
      <Card className="hidden p-3 xl:sticky xl:top-4 xl:block">
        <h2 className="px-2 pb-2 pt-1 text-sm font-semibold text-foreground">Choose a role</h2>
        <ul aria-label="Roles" className="space-y-1">
          {roles.map((entry) => (
            <li key={entry.role}>
              <button
                type="button"
                aria-pressed={entry.role === role.role}
                onClick={() => {
                  setResetNotice(undefined);
                  onSelect(entry.role);
                }}
                className={cn(
                  "flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-start outline-none",
                  "focus-visible:ring-2 focus-visible:ring-ring",
                  entry.role === role.role
                    ? "border-accent/30 bg-accent/10 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{TENANT_ROLE_LABEL[entry.role]}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {countLabel(entry.role)}{edited.has(entry.role) ? " · Unsaved" : ""}
                  </span>
                </span>
                {!entry.editable && <Lock aria-label="Read only" className="size-3.5 shrink-0" />}
                {entry.role === role.role && entry.editable && <Check aria-hidden="true" className="size-4 shrink-0 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <section aria-labelledby="selected-role-heading" className="min-w-0 space-y-4">
        <Card className="space-y-3 p-4 sm:space-y-4 sm:p-5">
          <div className="space-y-2 border-b border-border pb-3 xl:hidden">
            <p className="text-sm font-medium text-foreground">Choose a role</p>
            <Combobox
              aria-label="Choose a role"
              value={role.role}
              onChange={(value) => {
                const match = roles.find((entry) => entry.role === value);
                if (match) {
                  setResetNotice(undefined);
                  onSelect(match.role);
                }
              }}
              options={roles.map((entry) => ({
                value: entry.role,
                label: TENANT_ROLE_LABEL[entry.role],
                description: [
                  countLabel(entry.role),
                  !entry.editable && "Read only",
                  edited.has(entry.role) && "Unsaved changes",
                ].filter(Boolean).join(" · "),
              }))}
              searchPlaceholder="Search roles…"
              clearable={false}
            />
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="selected-role-heading" className="text-lg font-semibold tracking-tight text-foreground">
                {roleLabel} permissions
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{ROLE_DESCRIPTION[role.role]}</p>
              <p role="status" className={notice ? "mt-2 text-sm text-muted-foreground" : "sr-only"}>{notice}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!role.editable && <Badge variant="neutral">Read only</Badge>}
              <Button
                variant="outline"
                size="sm"
                icon={<RotateCcw />}
                disabled={saving || !role.editable || usingDefaults}
                title={role.editable && usingDefaults ? "Default permissions are already selected" : undefined}
                onClick={() => setResetNotice({ role: role.role, message: onReset() })}
              >
                Reset to default
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground sm:gap-x-5 sm:text-sm">
            <span className="inline-flex items-center gap-2">
              <UsersRound aria-hidden="true" className="size-4" />
              {role.memberCount === 0
                ? "No assigned accounts"
                : `${role.memberCount} assigned ${role.memberCount === 1 ? "account" : "accounts"}`}
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4" />
              {countLabel(role.role)}{hasDraft ? " in draft" : ""}
            </span>
          </div>
        </Card>

        <div className="flex sm:justify-end">
          <Input
            type="search"
            aria-label="Search permissions"
            placeholder="Search permissions…"
            prefix={<Search aria-hidden="true" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-h-10 w-full sm:w-56"
          />
        </div>

        {groups.map((group) => {
          const entries = catalog.filter((entry) => entry.group === group);
          const shown = entries.filter(matches);
          if (shown.length === 0) return null;
          return (
            <Card key={group} className="divide-y divide-border">
              <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-t-xl bg-surface-muted px-4 py-2.5 sm:px-5">
                <h3 className="text-sm font-semibold text-foreground">{group}</h3>
                <span className="text-xs text-muted-foreground">
                  {entries.filter((entry) => effective.has(entry.key)).length} of {entries.length} allowed
                </span>
              </div>
              {shown.map((entry) => {
                const allowed = effective.has(entry.key);
                const related = catalog.filter((permission) => entry.requires.includes(permission.key));
                const missing = related.filter((permission) => !effective.has(permission.key));
                const usesThis = catalog.filter((permission) =>
                  permission.requires.includes(entry.key) && effective.has(permission.key),
                );
                const relation = missing.length > 0
                  ? `Turning this on also enables ${missing.map((item) => item.label).join(", ")}.`
                  : related.length > 0
                    ? `Requires ${related.map((item) => item.label).join(", ")}.`
                    : null;
                const id = `permission-${entry.key}`;
                return (
                  <div key={entry.key} className="flex items-center justify-between gap-3 px-4 py-3 sm:gap-5 sm:px-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p id={`${id}-name`} className="text-sm font-medium text-foreground">{entry.label}</p>
                        {pendingKeys.has(entry.key) && <Badge variant="warning">Pending</Badge>}
                      </div>
                      <div id={`${id}-description`} className="mt-0.5 space-y-1">
                        <p className="text-sm text-muted-foreground">{entry.description}</p>
                        {relation && role.editable && (
                          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                            <Link2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-accent" /> {relation}
                          </p>
                        )}
                        {usesThis.length > 0 && role.editable && (
                          <p className="text-xs text-muted-foreground">
                            Turning this off also disables {usesThis.map((item) => item.label).join(", ")}.
                          </p>
                        )}
                      </div>
                    </div>
                    {role.editable ? (
                      <label htmlFor={id} className="flex min-h-11 min-w-14 shrink-0 cursor-pointer flex-col items-end justify-center gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                        <span className={cn("text-xs font-medium", allowed ? "text-success" : "text-muted-foreground")} aria-hidden="true">
                          {allowed ? "Allowed" : "Off"}
                        </span>
                        <Switch
                          id={id}
                          aria-labelledby={`${id}-name`}
                          aria-describedby={`${id}-description`}
                          className="scroll-my-28"
                          checked={allowed}
                          disabled={saving}
                          onCheckedChange={(value) => {
                            setResetNotice(undefined);
                            onToggle(entry.key, value);
                          }}
                        />
                      </label>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-success">
                        <Check aria-hidden="true" className="size-4" /> Allowed
                      </span>
                    )}
                  </div>
                );
              })}
            </Card>
          );
        })}
        {!catalog.some(matches) && (
          <Card className="p-5 text-sm text-muted-foreground">
            No permissions match <span className="text-foreground">“{search.trim()}”</span>.
            <Button variant="ghost" size="sm" onClick={() => setSearch("")}>Clear search</Button>
          </Card>
        )}

        {hasDraft && (
          <PermissionReview
            subject={roleLabel}
            changes={changes.map((entry) => {
              const allowed = effective.has(entry.key);
              const accessChanged = allowed !== role.permissions[entry.key]?.granted;
              return {
                key: entry.key,
                label: entry.label,
                detail: accessChanged ? (allowed ? "Will be allowed" : "Will turn off") : "Setting will change",
                allowed: accessChanged && allowed,
              };
            })}
            saving={saving}
            onDiscard={() => {
              setResetNotice(undefined);
              onDiscard();
            }}
            onSave={() => {
              setResetNotice(undefined);
              onSave();
            }}
          />
        )}
      </section>
    </div>
  );
}
