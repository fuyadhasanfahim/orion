import type { LucideIcon } from "lucide-react";

export interface NavLeaf {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: { text: string; accessibleLabel: string };
  /** Rendered as an inert, muted row instead of a link — for IA that has no route yet. */
  disabled?: boolean;
  /** Match only this exact pathname, not its descendants (e.g. an Overview root). */
  exact?: boolean;
  /** Permission key needed to see this link; omitted = everyone. UI hint only. */
  permission?: string;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  href?: string;
  /** Match only this exact pathname, not its descendants (e.g. an Overview root). */
  exact?: boolean;
  children?: NavLeaf[];
}
