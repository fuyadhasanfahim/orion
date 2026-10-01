import {
  BarChart3,
  BedDouble,
  CalendarCheck,
  Layers,
  LayoutDashboard,
  Mail,
  Settings,
  Sparkles,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { NavGroup } from "@/components/layout/nav-types";
import type { TenantContext } from "@/lib/tenant/context";
import { BILLING_ROLES } from "@/lib/billing";

// Grouped by who works there, not by data type: the front desk lives in
// Front desk, housekeeping in Rooms, owners/admins in Team. `roles` only
// hides links a role can't use — the server still enforces every request.
export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  {
    label: "Front desk",
    icon: CalendarCheck,
    children: [
      { label: "Reservations", href: "/reservations", icon: CalendarCheck },
      { label: "Guests", href: "/guests", icon: Users },
      { label: "Billing", href: "/billing", icon: Wallet, roles: BILLING_ROLES },
    ],
  },
  {
    label: "Rooms",
    icon: BedDouble,
    children: [
      { label: "Rooms", href: "/rooms", icon: BedDouble },
      { label: "Room types", href: "/room-types", icon: Layers },
      { label: "Housekeeping", href: "/housekeeping", icon: Sparkles },
    ],
  },
  {
    label: "Team",
    icon: UserCog,
    children: [
      { label: "Staff", href: "/staff", icon: UserCog },
      { label: "Invitations", href: "/invitations", icon: Mail, roles: ["OWNER", "ADMIN"] },
    ],
  },
  {
    label: "Hotel",
    icon: Settings,
    children: [
      { label: "Reports", href: "/reports", icon: BarChart3, disabled: true },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

// Platform view (Super Admin, read-only) sees every page.
export function navForAccess(access: TenantContext["access"]): NavGroup[] {
  const allowed = (roles?: readonly string[]) =>
    !roles || access.mode === "PLATFORM_VIEW" || roles.includes(access.role);
  return NAV_ITEMS.map((group) =>
    group.children ? { ...group, children: group.children.filter((child) => allowed(child.roles)) } : group,
  ).filter((group) => !group.children || group.children.length > 0);
}
