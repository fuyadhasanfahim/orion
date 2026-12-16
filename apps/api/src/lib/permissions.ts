import type { TenantRole } from "../generated/prisma/enums.js";

// The permission catalog. Keys are what routes check (requirePermission) and
// what the Settings → Permissions screen edits. A hotel only stores
// *overrides* (RolePermission / MemberPermission rows); everything else falls
// back to `defaultRoles`, which match the role gates the app shipped with.

export const PERMISSIONS = [
    {
        key: "reservations.manage",
        group: "Front desk",
        label: "Manage reservations",
        description: "Create and edit bookings, check guests in and out, cancel, mark no-show.",
        defaultRoles: ["ADMIN", "MANAGER", "RECEPTIONIST"],
        requires: ["rooms.view"],
    },
    {
        key: "rooms.view",
        group: "Rooms",
        label: "View rooms",
        description: "See rooms, room types, and housekeeping status.",
        defaultRoles: [
            "ADMIN",
            "MANAGER",
            "RECEPTIONIST",
            "HOUSEKEEPER",
            "ACCOUNTANT",
            "MAINTENANCE",
        ],
    },
    {
        key: "rooms.manage",
        group: "Rooms",
        label: "Manage room inventory",
        description: "Add, edit and delete rooms and room types; schedule maintenance blocks.",
        defaultRoles: ["ADMIN", "MANAGER"],
        requires: ["rooms.view"],
    },
    {
        key: "rooms.status",
        group: "Rooms",
        label: "Update room status",
        description: "Mark rooms dirty, cleaning, inspected, clean or out of service.",
        defaultRoles: ["ADMIN", "MANAGER"],
        requires: ["rooms.view"],
    },
    {
        key: "rates.manage",
        group: "Rooms",
        label: "Manage rate plans",
        description:
            "Seasonal, weekend and corporate prices on top of each room type's base price.",
        defaultRoles: ["ADMIN", "MANAGER"],
        requires: ["rooms.view"],
    },
    {
        key: "tasks.manage",
        group: "Rooms",
        label: "Manage maintenance & tasks",
        description:
            "Assign, edit and cancel repair and housekeeping tasks. Anyone can report a task; the assignee updates their own.",
        defaultRoles: ["ADMIN", "MANAGER", "RECEPTIONIST"],
        requires: ["rooms.view"],
    },
    {
        key: "billing.view",
        group: "Billing",
        label: "View billing",
        description: "See folios, invoices, balances and billing stats.",
        defaultRoles: ["ADMIN", "MANAGER", "RECEPTIONIST", "ACCOUNTANT"],
    },
    {
        key: "billing.manage",
        group: "Billing",
        label: "Post charges & take payments",
        description: "Add folio charges, record payments and refunds, issue invoices.",
        defaultRoles: ["ADMIN", "MANAGER", "RECEPTIONIST", "ACCOUNTANT"],
        requires: ["billing.view"],
    },
    {
        key: "billing.void",
        group: "Billing",
        label: "Void charges & payments",
        description: "Reverse a posted charge or a recorded payment (with a reason).",
        defaultRoles: ["ADMIN", "MANAGER", "ACCOUNTANT"],
        requires: ["billing.view"],
    },
    {
        key: "billing.discount",
        group: "Billing",
        label: "Give discounts",
        description: "Apply a percentage or fixed discount to a stay's folio (with a reason).",
        defaultRoles: ["ADMIN", "MANAGER"],
        requires: ["billing.view"],
    },
    {
        key: "billing.discount_override",
        group: "Billing",
        label: "Give large discounts",
        description:
            "Give a discount above the hotel's discount limit (set by the owner in Settings → Fraud controls).",
        defaultRoles: ["ADMIN"],
        requires: ["billing.discount"],
    },
    {
        key: "reports.view",
        group: "Reports",
        label: "View reports & activity log",
        description: "Revenue, occupancy and payment reports, and the staff activity log.",
        defaultRoles: ["ADMIN", "MANAGER", "ACCOUNTANT"],
    },
    {
        key: "staff.invite",
        group: "Team",
        label: "Invite & manage invitations",
        description: "Invite staff, resend, revoke and delete invitations.",
        defaultRoles: ["ADMIN"],
    },
    {
        key: "staff.manage",
        group: "Team",
        label: "Change roles & remove staff",
        description: "Move a staff member to another role or remove them from the hotel.",
        defaultRoles: ["ADMIN"],
    },
    {
        key: "leave.apply_for_others",
        group: "Team",
        label: "Apply for leave on behalf of employees",
        description: "Submit leave requests for employees, including those without an Orion login.",
        defaultRoles: ["ADMIN"],
    },
    {
        key: "leave.approve",
        group: "Team",
        label: "Approve & reject leave requests",
        description: "Review employee leave requests and receive alerts for pending requests.",
        defaultRoles: ["ADMIN"],
    },
    {
        key: "settings.manage",
        group: "Hotel",
        label: "Change hotel settings",
        description: "Hotel profile, VAT and service charge, check-in/out times.",
        defaultRoles: ["ADMIN"],
    },
    {
        key: "payroll.view",
        group: "Payroll",
        label: "View payroll and payslips",
        description: "View employee salary, allowances, deductions and monthly payslips.",
        defaultRoles: [],
    },
    {
        key: "payroll.manage",
        group: "Payroll",
        label: "Edit monthly payroll",
        description: "Edit monthly payroll drafts, mark them reviewed or return them to draft.",
        defaultRoles: [],
        requires: ["payroll.view"],
    },
    {
        key: "payroll.approve",
        group: "Payroll",
        label: "Approve reviewed payroll",
        description: "Approve reviewed payslips and lock their amounts.",
        defaultRoles: [],
        requires: ["payroll.view"],
    },
    {
        key: "payroll.pay",
        group: "Payroll",
        label: "Record payroll payments",
        description: "Record a payment reference and mark an approved payslip paid.",
        defaultRoles: [],
        requires: ["payroll.view"],
    },
    {
        key: "accounting.view",
        group: "Accounting",
        label: "View accounting",
        description: "View billed revenue, collections, receivables, and expense totals.",
        defaultRoles: ["ADMIN", "ACCOUNTANT"],
    },
    {
        key: "accounting.manage",
        group: "Accounting",
        label: "Record operating expenses",
        description: "Record an operating expense that the hotel already paid.",
        defaultRoles: [],
        requires: ["accounting.view"],
    },
] as const satisfies readonly {
    key: string;
    group: string;
    label: string;
    description: string;
    defaultRoles: readonly TenantRole[];
    requires?: readonly string[];
}[];

export type Permission = (typeof PERMISSIONS)[number]["key"];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key) as Permission[];

// Read-only permissions — what Super Admin platform view gets.
const VIEW_PERMISSIONS: Permission[] = ["rooms.view", "billing.view", "reports.view"];

// Roles whose permissions a hotel can edit. OWNER always has everything and
// is never editable, so nobody can lock the hotel out of its own settings.
export const EDITABLE_ROLES = [
    "ADMIN",
    "MANAGER",
    "RECEPTIONIST",
    "HOUSEKEEPER",
    "ACCOUNTANT",
    "MAINTENANCE",
] as const satisfies readonly TenantRole[];

export function isPermission(value: string): value is Permission {
    return (PERMISSION_KEYS as string[]).includes(value);
}

export function roleDefault(role: TenantRole, permission: Permission): boolean {
    if (role === "OWNER") return true;
    const entry = PERMISSIONS.find((p) => p.key === permission)!;
    return (entry.defaultRoles as readonly TenantRole[]).includes(role);
}

export type Overrides = ReadonlyMap<string, boolean>;

function collectPrerequisites(key: Permission, found = new Set<Permission>()) {
    const entry = PERMISSIONS.find((permission) => permission.key === key);
    if (entry && "requires" in entry) {
        for (const prerequisite of entry.requires) {
            if (found.has(prerequisite)) continue;
            found.add(prerequisite);
            collectPrerequisites(prerequisite, found);
        }
    }
    return found;
}

const prerequisites = new Map(PERMISSION_KEYS.map((key) => [key, [...collectPrerequisites(key)]]));

export function permissionPrerequisites(key: Permission): readonly Permission[] {
    return prerequisites.get(key)!;
}

export const PREREQUISITE_KEYS = new Set([...prerequisites.values()].flat());

export function prerequisitesToRestore(changes: Partial<Record<Permission, boolean | null>>) {
    const keys = PERMISSION_KEYS.flatMap((key) =>
        changes[key] === true ? permissionPrerequisites(key) : [],
    );
    return [...new Set(keys)].filter((key) => !(key in changes));
}

/**
 * Each grant includes its prerequisites. An explicit denial blocks inherited
 * access. A staff grant can include prerequisites denied at the role level,
 * while a denial for that same staff member still takes precedence.
 */
export function resolvePermissions(
    role: TenantRole,
    roleOverrides: Overrides = new Map(),
    memberOverrides: Overrides = new Map(),
): Permission[] {
    if (role === "OWNER") return [...PERMISSION_KEYS];
    const granted = new Set<Permission>();
    for (const key of PERMISSION_KEYS) {
        const memberGrant = memberOverrides.get(key);
        if (!(memberGrant ?? roleOverrides.get(key) ?? roleDefault(role, key))) continue;
        const required = permissionPrerequisites(key);
        const blocked = required.some(
            (dependency) =>
                (memberOverrides.get(dependency) ??
                    (memberGrant === true ? undefined : roleOverrides.get(dependency))) === false,
        );
        if (blocked) continue;
        granted.add(key);
        for (const dependency of required) granted.add(dependency);
    }
    return PERMISSION_KEYS.filter((key) => granted.has(key));
}

export function platformViewPermissions(): Permission[] {
    return [...VIEW_PERMISSIONS];
}
