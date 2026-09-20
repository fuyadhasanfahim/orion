import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { SessionUser } from "@/lib/auth/session";
import { MobileSidebar } from "./mobile-sidebar";
import { OrgSwitcher } from "./org-switcher";
import { NotificationsButton } from "./notifications-button";
import { UserMenu } from "./user-menu";
import { Breadcrumb } from "./breadcrumb";

export function Header({ user }: { user: SessionUser }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-glass-surface px-4 py-3 backdrop-blur-xl sm:px-6">
      <MobileSidebar />
      {/* Organization data has no backend yet (Organization/Hotel task) — shown as a placeholder, independent of the real authenticated identity below. */}
      <OrgSwitcher organizationName="Your hotel" />
      <div className="hidden h-5 w-px bg-border sm:block" />
      <div className="hidden sm:block">
        <Breadcrumb />
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <NotificationsButton />
        <ThemeToggle />
        <UserMenu name={user.name} email={user.email} />
      </div>
    </header>
  );
}
