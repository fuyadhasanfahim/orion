import {
  BarChart3,
  BedDouble,
  CalendarCheck,
  Hotel,
  LayoutDashboard,
  Layers,
  Receipt,
  Settings,
  Sparkles,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavLeaf {
  label: string;
  href: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  href?: string;
  children?: NavLeaf[];
}

export const NAV_ITEMS: NavGroup[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  {
    label: "Hotel",
    icon: Hotel,
    children: [
      { label: "Rooms", href: "/rooms", icon: BedDouble },
      { label: "Room Types", href: "/room-types", icon: Layers },
    ],
  },
  { label: "Reservations", href: "/reservations", icon: CalendarCheck },
  { label: "Guests", href: "/guests", icon: Users },
  {
    label: "Operations",
    icon: Sparkles,
    children: [{ label: "Housekeeping", href: "/housekeeping", icon: Sparkles }],
  },
  { label: "Staff", href: "/staff", icon: UserCog },
  {
    label: "Finance",
    icon: Wallet,
    children: [{ label: "Invoices", href: "/invoices", icon: Receipt }],
  },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
];
