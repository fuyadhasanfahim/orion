import type { TenantRole } from "@/app/(merchant)/staff/_components/types";

// Mirrors apps/api/src/modules/permissions/permissions.service.ts.
export interface CatalogEntry {
  key: string;
  group: string;
  label: string;
  description: string;
  defaultRoles: TenantRole[];
  requires: string[];
}

export interface RolePermissions {
  role: TenantRole;
  editable: boolean;
  memberCount: number;
  overrides: Grants;
  permissions: Record<string, { granted: boolean; isDefault: boolean }>;
}

export interface Overview {
  catalog: CatalogEntry[];
  roles: RolePermissions[];
}

export type Grants = Partial<Record<string, boolean>>;
export type Changes = Partial<Record<string, boolean | null>>;

export function withPermissionChange<T extends Changes>(catalog: CatalogEntry[], changes: T, key: string, value: T[string]): T {
  const next = { ...changes, [key]: value };
  if (value === true) {
    for (const dependency of catalog.find((entry) => entry.key === key)?.requires ?? []) {
      if (next[dependency] === false) delete next[dependency];
    }
  }
  return next;
}

// Preview the same prerequisite rules used by the permissions API.
export function previewOverrides(catalog: CatalogEntry[], saved: Grants, changes: Changes): Grants {
  const next = { ...saved };
  for (const entry of catalog) {
    if (changes[entry.key] === true) {
      for (const dependency of entry.requires) {
        if (changes[dependency] === undefined && next[dependency] === false) delete next[dependency];
      }
    }
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete next[key];
    else if (value !== undefined) next[key] = value;
  }
  return next;
}

// Role updates omit values that match the preset, unless an explicit denial
// is needed to block another permission from granting a prerequisite.
export function previewRoleOverrides(catalog: CatalogEntry[], role: RolePermissions, changes: Changes): Grants {
  const overrides = previewOverrides(catalog, role.overrides, changes);
  const prerequisites = new Set(catalog.flatMap((entry) => entry.requires));
  for (const entry of catalog) {
    const value = changes[entry.key];
    if (value === entry.defaultRoles.includes(role.role) && (value || !prerequisites.has(entry.key))) {
      delete overrides[entry.key];
    }
  }
  return overrides;
}

export function previewAccess(catalog: CatalogEntry[], role: TenantRole, roleOverrides: Grants, staffOverrides: Grants = {}) {
  const granted = new Set<string>();
  const requiredBy = new Map<string, string[]>();
  const blockedBy = new Map<string, string[]>();

  for (const entry of catalog) {
    const staffGrant = staffOverrides[entry.key];
    if (!(staffGrant ?? roleOverrides[entry.key] ?? (role === "OWNER" || entry.defaultRoles.includes(role)))) continue;
    const blocked = entry.requires.filter((key) =>
      (staffOverrides[key] ?? (staffGrant === true ? undefined : roleOverrides[key])) === false,
    );
    if (blocked.length) {
      blockedBy.set(entry.key, blocked);
      continue;
    }
    granted.add(entry.key);
    for (const key of entry.requires) {
      const sources = requiredBy.get(key) ?? [];
      sources.push(entry.key);
      requiredBy.set(key, sources);
    }
  }

  return {
    direct: granted,
    requiredBy,
    blockedBy,
    effective: new Set([...granted, ...requiredBy.keys()]),
  };
}
