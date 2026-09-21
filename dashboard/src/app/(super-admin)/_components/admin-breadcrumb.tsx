"use client";

import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./nav-config";

function findLabel(pathname: string): string {
  for (const item of NAV_ITEMS) {
    if (item.href && (item.href === "/platform" ? pathname === "/platform" : pathname.startsWith(item.href))) {
      return item.label;
    }
    const child = item.children?.find((c) => pathname.startsWith(c.href));
    if (child) return child.label;
  }
  return "Platform";
}

export function PlatformBreadcrumb() {
  const pathname = usePathname();
  const label = findLabel(pathname);

  return (
    <div className="hidden items-center gap-1.5 text-sm sm:flex">
      <span className="text-muted-foreground">Orion Platform</span>
      <span className="text-muted-foreground/50">/</span>
      <span className="font-medium text-foreground">{label}</span>
    </div>
  );
}
