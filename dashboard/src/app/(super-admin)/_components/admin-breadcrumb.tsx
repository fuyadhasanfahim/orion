"use client";

import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./nav-config";
import { msg } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/provider";

function findLabel(pathname: string): string {
  for (const item of NAV_ITEMS) {
    if (item.href && (item.exact ? pathname === item.href : pathname.startsWith(item.href))) {
      return item.label;
    }
    const child = item.children?.find((c) => pathname.startsWith(c.href));
    if (child) return child.label;
  }
  if (pathname.startsWith("/admin/profile")) return msg("Profile");
  return msg("Admin");
}

export function AdminBreadcrumb() {
  const pathname = usePathname();
  const label = findLabel(pathname);
  const t = useT();

  return (
    <div className="hidden items-center gap-1.5 text-sm sm:flex">
      <span className="text-muted-foreground">Orion Admin</span>
      <span className="text-muted-foreground/50">/</span>
      <span className="font-medium text-foreground">{t(label)}</span>
    </div>
  );
}
