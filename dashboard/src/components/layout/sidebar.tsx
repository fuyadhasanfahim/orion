import { SidebarNav } from "./sidebar-nav";
import type { NavGroup } from "./nav-types";

export function Sidebar({ items }: { items: NavGroup[] }) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-border-strong bg-sidebar lg:block">
      <div className="sticky top-0 h-screen">
        <SidebarNav items={items} />
      </div>
    </aside>
  );
}
