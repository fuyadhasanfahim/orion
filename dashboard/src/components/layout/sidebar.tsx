import { SidebarNav } from "./sidebar-nav";
import type { NavGroup } from "./nav-types";

// The aside itself is sticky and viewport-tall (self-start opts it out of
// the flex row's stretch), so it never scrolls away with a long page — only
// its own nav scrolls when the menu is taller than the screen.
export function Sidebar({
  items,
  brand,
  footer,
}: {
  items: NavGroup[];
  brand?: string;
  footer?: React.ReactNode;
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 self-start border-r border-border-strong bg-sidebar lg:block">
      <SidebarNav items={items} brand={brand} footer={footer} />
    </aside>
  );
}
