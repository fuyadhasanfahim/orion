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

// "Overview", "Organizations", and "Invitations" are real routes today.
// Everything else previews the platform IA the next steps will build out —
// rendered disabled, not as dead links or fake "coming soon" pages.
export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true },
  {
    label: "Platform",
    icon: Building2,
    children: [
      { label: "Organizations", href: "/admin/organizations", icon: Building2 },
      { label: "Invitations", href: "/admin/invitations", icon: Mail },
      { label: "Users", href: "/admin/users", icon: Users, disabled: true },
    ],
  },
  {
    label: "Business",
    icon: Wallet,
    children: [
      { label: "Subscriptions", href: "/admin/subscriptions", icon: CreditCard, disabled: true },
      { label: "Billing", href: "/admin/billing", icon: Receipt, disabled: true },
    ],
  },
  {
    label: "System",
    icon: Settings,
    children: [
      { label: "Activity", href: "/admin/activity", icon: Activity, disabled: true },
      { label: "Settings", href: "/admin/settings", icon: Settings, disabled: true },
    ],
  },
];
