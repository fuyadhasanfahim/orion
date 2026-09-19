import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { MockUser, MockOrganization } from "@/lib/mock-auth";
import { MobileSidebar } from "./mobile-sidebar";
import { OrgSwitcher } from "./org-switcher";
import { NotificationsButton } from "./notifications-button";
import { UserMenu } from "./user-menu";
import { Breadcrumb } from "./breadcrumb";

export function Header({
  user,
  organization,
}: {
  user: MockUser;
  organization: MockOrganization | null;
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-glass-surface px-4 py-3 backdrop-blur-xl sm:px-6">
      <MobileSidebar />
      <OrgSwitcher organizationName={organization?.name ?? "Your hotel"} />
      <div className="hidden h-5 w-px bg-border sm:block" />
      <div className="hidden sm:block">
        <Breadcrumb />
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <NotificationsButton />
        <ThemeToggle />
        <UserMenu name={user.name} email={user.email} role={user.role} />
      </div>
    </header>
  );
}
