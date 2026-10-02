import {
  Activity,
  Building2,
  CreditCard,
  LayoutDashboard,
  Mail,
  Receipt,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import type { NavGroup } from "@/components/layout/nav-types";
import { msg } from "@/lib/i18n/translate";

// Platform Settings is the one entry without a route yet — rendered
// disabled, not as a dead link or a fake "coming soon" page.
export const NAV_ITEMS: NavGroup[] = [
  { label: msg("Overview"), href: "/admin", icon: LayoutDashboard, exact: true },
  {
    label: msg("Platform"),
    icon: Building2,
    children: [
      { label: msg("Organizations"), href: "/admin/organizations", icon: Building2 },
      { label: msg("Invitations"), href: "/admin/invitations", icon: Mail },
      { label: msg("Users"), href: "/admin/users", icon: Users },
    ],
  },
  {
    label: msg("Business"),
    icon: Wallet,
    children: [
      { label: msg("Subscriptions"), href: "/admin/subscriptions", icon: CreditCard },
      { label: msg("Billing"), href: "/admin/billing", icon: Receipt },
    ],
  },
  {
    label: msg("System"),
    icon: Settings,
    children: [
      { label: msg("Activity"), href: "/admin/activity", icon: Activity },
      { label: msg("Settings"), href: "/admin/settings", icon: Settings, disabled: true },
    ],
  },
];
