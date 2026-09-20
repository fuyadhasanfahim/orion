import type { LucideIcon } from "lucide-react";

export interface NavLeaf {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Rendered as an inert, muted row instead of a link — for IA that has no route yet. */
  disabled?: boolean;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  href?: string;
  children?: NavLeaf[];
}
