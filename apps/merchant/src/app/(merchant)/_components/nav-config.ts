import {
  BarChart3,
  BedDouble,
  Calculator,
  CreditCard,
  CalendarCheck,
  CalendarDays,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles,
  Tags,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import type { NavGroup, NavLeaf } from "@orion/ui/layout/nav-types";
import { useNotifications } from "@orion/ui/layout/notifications-button";
import type { TenantContext } from "@/lib/tenant/context";
import { can, isOwner, type Permission } from "@/lib/tenant/access";

type MerchantNavLeaf = NavLeaf & { permission?: Permission; ownerOnly?: boolean; tenantOnly?: boolean };
type MerchantNavGroup = Omit<NavGroup, "children"> & { children?: MerchantNavLeaf[]; permission?: Permission };

// Daily desk work comes first, followed by room operations and administration.
export const NAV_ITEMS: MerchantNavGroup[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
  {
    label: "Front desk",
    icon: CalendarCheck,
    children: [
      { label: "Reservations", href: "/reservations", icon: CalendarCheck },
      { label: "Guests", href: "/guests", icon: Users },
    ],
  },
  {
    label: "Room operations",
    icon: BedDouble,
    children: [
      { label: "Rooms", href: "/rooms", icon: BedDouble, permission: "rooms.view" },
      { label: "Housekeeping", href: "/housekeeping", icon: Sparkles, permission: "rooms.view" },
      { label: "Maintenance", href: "/tasks", icon: Wrench },
    ],
  },
  {
    label: "HR & Payroll",
    icon: UserCog,
    children: [
      { label: "Employees", href: "/staff", icon: UserCog },
      { label: "Attendance", href: "/attendance", icon: CalendarCheck, permission: "staff.manage", tenantOnly: true },
      { label: "Leave", href: "/leave", icon: CalendarDays, tenantOnly: true },
      { label: "Roles and permissions", href: "/roles-access", icon: ShieldCheck, ownerOnly: true },
      { label: "Payroll", href: "/payroll", icon: Wallet, permission: "payroll.view" },
    ],
  },
  { label: "Accounting", href: "/accounting", icon: Calculator, permission: "accounting.view" },
  {
    label: "Management",
    icon: Settings,
    children: [
      { label: "Billing", href: "/billing", icon: Wallet, permission: "billing.view" },
      { label: "Rate plans", href: "/rate-plans", icon: Tags },
      { label: "Reports", href: "/reports", icon: BarChart3, permission: "reports.view" },
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Subscription", href: "/subscription", icon: CreditCard, permission: "settings.manage" },
    ],
  },
];

export function useTenantNav(access: TenantContext["access"], notificationScope: string): NavGroup[] {
  const owner = isOwner(access);
  const canApprove = access.mode === "TENANT" && can(access, "leave.approve");
  const { data } = useNotifications({ scope: notificationScope, enabled: canApprove });
  const pending = canApprove ? data?.leavePendingCount ?? 0 : 0;
  const leaveBadge = pending > 0 ? {
    text: String(pending),
    accessibleLabel: pending === 1 ? "1 pending request" : `${pending} pending requests`,
  } : undefined;
  const allowed = ({ permission, ownerOnly, tenantOnly }: MerchantNavLeaf) => {
    if (tenantOnly && access.mode !== "TENANT") return false;
    return ownerOnly ? owner : !permission || (access.mode === "PLATFORM_VIEW" && permission !== "payroll.view") || owner || can(access, permission);
  };
  return NAV_ITEMS.filter(({ permission }) => !permission || can(access, permission)).map((group) =>
    group.children ? {
      ...group,
      children: group.children.filter(allowed).map((item) => item.href === "/leave" ? { ...item, badge: leaveBadge } : item),
    } : group,
  ).filter((group) => !group.children || group.children.length > 0);
}
