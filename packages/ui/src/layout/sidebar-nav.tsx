"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hotel } from "lucide-react";
import { cn } from "@orion/shared/utils";
import type { NavGroup, NavLeaf } from "./nav-types";

function isActive(pathname: string, item: NavLeaf) {
  return item.href === "/" || item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

function NavLink({ item, pathname, onNavigate }: { item: NavLeaf; pathname: string; onNavigate?: () => void }) {
  if (item.disabled) {
    return (
      <div
        aria-disabled="true"
        className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground/50"
      >
        <item.icon className="size-4 shrink-0" />
        {item.label}
        <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
          Soon
        </span>
      </div>
    );
  }

  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-surface text-foreground shadow-sm glow-accent-sm"
          : "text-muted-foreground hover:bg-surface/70 hover:text-foreground",
      )}
    >
      {active && (
        <span
          className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent"
          aria-hidden="true"
        />
      )}
      <item.icon className="size-4 shrink-0" />
      {item.label}
      {item.badge && (
        <span className="ml-auto rounded-full bg-muted px-1.5 text-xs font-medium tabular-nums text-foreground">
          <span aria-hidden="true">{item.badge.text}</span>
          <span className="sr-only">{item.badge.accessibleLabel}</span>
        </span>
      )}
    </Link>
  );
}

export function SidebarNav({
  items,
  onNavigate,
  brand = "Orion",
}: {
  items: NavGroup[];
  onNavigate?: () => void;
  brand?: string;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 px-4 py-5 text-accent">
        <Hotel className="size-5" />
        <span className="text-sm font-semibold tracking-wide text-foreground uppercase">{brand}</span>
      </div>

      <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) =>
          item.children ? (
            <div key={item.label} className="space-y-1">
              {/* A plain section label — not a link, so it shouldn't look like one. */}
              <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
                {item.label}
              </p>
              <div className="space-y-0.5">
                {item.children.map((child) => (
                  <NavLink key={child.label} item={child} pathname={pathname} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          ) : (
            <div key={item.href} className="space-y-0.5">
              <NavLink item={item as NavLeaf} pathname={pathname} onNavigate={onNavigate} />
            </div>
          ),
        )}
      </nav>
    </div>
  );
}
