import {
  BarChart3,
  BedDouble,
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
import { msg } from "@/lib/i18n/translate";
import type { TenantContext } from "@/lib/tenant/context";
import { can, isOwner } from "@/lib/tenant/access";

// Grouped by who works there, not by data type: the front desk lives in
// Front desk, housekeeping in Rooms, owners/admins in Team. `permission` only
// hides links a member can't use — the server still enforces every request.
export const NAV_ITEMS: NavGroup[] = [
  { label: msg("Overview"), href: "/dashboard", icon: LayoutDashboard, exact: true },
  {
    label: msg("Front desk"),
    icon: CalendarCheck,
    children: [
      { label: msg("Reservations"), href: "/reservations", icon: CalendarCheck },
      { label: msg("Availability"), href: "/calendar", icon: CalendarDays },
      { label: msg("Guests"), href: "/guests", icon: Users },
      { label: msg("Billing"), href: "/billing", icon: Wallet, permission: "billing.view" },
    ],
  },
  {
    label: msg("Rooms"),
    icon: BedDouble,
    children: [
      { label: msg("Rooms"), href: "/rooms", icon: BedDouble },
      { label: msg("Room types"), href: "/room-types", icon: Layers },
      { label: msg("Rate plans"), href: "/rate-plans", icon: Tags },
      { label: msg("Housekeeping"), href: "/housekeeping", icon: Sparkles },
      { label: msg("Maintenance"), href: "/tasks", icon: Wrench },
    ],
  },
  {
    label: msg("Team"),
    icon: UserCog,
    children: [
      { label: msg("Staff"), href: "/staff", icon: UserCog },
      { label: msg("Invitations"), href: "/invitations", icon: Mail, permission: "staff.invite" },
    ],
  },
  {
    label: msg("Hotel"),
    icon: Settings,
    children: [
      { label: msg("Reports"), href: "/reports", icon: BarChart3, permission: "reports.view" },
      { label: msg("Settings"), href: "/settings", icon: Settings },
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
