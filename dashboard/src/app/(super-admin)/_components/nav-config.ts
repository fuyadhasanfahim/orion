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

// Only "Overview" is a real route today. Everything else previews the
// platform IA the next steps will build out — rendered disabled, not as
// dead links or fake "coming soon" pages.
export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/platform", icon: LayoutDashboard },
  {
    label: "Platform",
    icon: Building2,
    children: [
      { label: "Organizations", href: "/platform/organizations", icon: Building2, disabled: true },
      { label: "Invitations", href: "/platform/invitations", icon: Mail, disabled: true },
      { label: "Users", href: "/platform/users", icon: Users, disabled: true },
    ],
  },
  {
    label: "Business",
    icon: Wallet,
    children: [
      { label: "Subscriptions", href: "/platform/subscriptions", icon: CreditCard, disabled: true },
      { label: "Billing", href: "/platform/billing", icon: Receipt, disabled: true },
    ],
  },
  {
    label: "System",
    icon: Settings,
    children: [
      { label: "Activity", href: "/platform/activity", icon: Activity, disabled: true },
      { label: "Settings", href: "/platform/settings", icon: Settings, disabled: true },
    ],
  },
];
