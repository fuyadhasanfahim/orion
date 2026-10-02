"use client";

import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./nav-config";
import { msg } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/provider";

function findLabel(pathname: string): { group?: string; label: string } {
  for (const item of NAV_ITEMS) {
    if (item.children) {
      const child = item.children.find((c) => pathname.startsWith(c.href));
      // Skip the section when it would just repeat the page ("Rooms / Rooms").
      if (child) return { group: item.label === child.label ? undefined : item.label, label: child.label };
    } else if (item.href && (item.exact ? pathname === item.href : pathname.startsWith(item.href))) {
      return { label: item.label };
    }
  }
  if (pathname.startsWith("/profile")) return { label: msg("Profile") };
  return { label: msg("Dashboard") };
}

export function Breadcrumb() {
  const pathname = usePathname();
  const { group, label } = findLabel(pathname);
  const t = useT();

  return (
    <div className="flex items-center gap-1.5 text-sm">
      {group && (
        <>
          <span className="text-muted-foreground">{t(group)}</span>
          <span className="text-muted-foreground/50">/</span>
        </>
      )}
      <span className="font-medium text-foreground">{t(label)}</span>
    </div>
  );
}
