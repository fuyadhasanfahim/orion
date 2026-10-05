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

// Platform Settings is the one entry without a route yet — rendered
// disabled, not as a dead link or a fake "coming soon" page.
export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true },
  {
    label: "Platform",
    icon: Building2,
    children: [
      { label: "Organizations", href: "/admin/organizations", icon: Building2 },
      { label: "Invitations", href: "/admin/invitations", icon: Mail },
      { label: "Users", href: "/admin/users", icon: Users },
    ],
  },
  {
    label: "Business",
    icon: Wallet,
    children: [
      { label: "Subscriptions", href: "/admin/subscriptions", icon: CreditCard },
      { label: "Billing", href: "/admin/billing", icon: Receipt },
    ],
  },
  {
    label: "System",
    icon: Settings,
    children: [
      { label: "Activity", href: "/admin/activity", icon: Activity },
      { label: "Settings", href: "/admin/settings", icon: Settings, disabled: true },
    ],
  },
];
