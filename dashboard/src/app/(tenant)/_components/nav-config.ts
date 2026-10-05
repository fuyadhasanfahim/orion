import {
  BarChart3,
  BedDouble,
  CreditCard,
  CalendarCheck,
  CalendarDays,
  Layers,
  LayoutDashboard,
  Mail,
  Settings,
  Sparkles,
  Tags,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import type { NavGroup } from "@/components/layout/nav-types";
import type { TenantContext } from "@/lib/tenant/context";
import { can, isOwner } from "@/lib/tenant/access";

// Grouped by who works there, not by data type: the front desk lives in
// Front desk, housekeeping in Rooms, owners/admins in Team. `permission` only
// hides links a member can't use — the server still enforces every request.
export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
  {
    label: "Front desk",
    icon: CalendarCheck,
    children: [
      { label: "Reservations", href: "/reservations", icon: CalendarCheck },
      { label: "Availability", href: "/calendar", icon: CalendarDays },
      { label: "Guests", href: "/guests", icon: Users },
      { label: "Billing", href: "/billing", icon: Wallet, permission: "billing.view" },
    ],
  },
  {
    label: "Rooms",
    icon: BedDouble,
    children: [
      { label: "Rooms", href: "/rooms", icon: BedDouble },
      { label: "Room types", href: "/room-types", icon: Layers },
      { label: "Rate plans", href: "/rate-plans", icon: Tags },
      { label: "Housekeeping", href: "/housekeeping", icon: Sparkles },
      { label: "Maintenance", href: "/tasks", icon: Wrench },
    ],
  },
  {
    label: "Team",
    icon: UserCog,
    children: [
      { label: "Staff", href: "/staff", icon: UserCog },
      { label: "Invitations", href: "/invitations", icon: Mail, permission: "staff.invite" },
    ],
  },
  {
    label: "Hotel",
    icon: Settings,
    children: [
      { label: "Reports", href: "/reports", icon: BarChart3, permission: "reports.view" },
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Subscription", href: "/subscription", icon: CreditCard, permission: "settings.manage" },
    ],
  },
];

// Platform view (Super Admin, read-only) sees every page.
export function navForAccess(access: TenantContext["access"]): NavGroup[] {
  const allowed = (permission?: string) =>
    !permission || access.mode === "PLATFORM_VIEW" || isOwner(access) || can(access, permission as never);
  return NAV_ITEMS.map((group) =>
    group.children ? { ...group, children: group.children.filter((child) => allowed(child.permission)) } : group,
  ).filter((group) => !group.children || group.children.length > 0);
}
