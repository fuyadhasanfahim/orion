import { requireSuperAdminSession } from "@/lib/auth/session";
import { PlatformSidebar } from "./_components/platform-sidebar";
import { PlatformHeader } from "./_components/header";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  // Real, database-backed authorization: redirects unless
  // session.user.platformRole === "SUPER_ADMIN". Never trusts the client.
  const session = await requireSuperAdminSession();

  return (
    <div className="flex min-h-screen">
      <PlatformSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <PlatformHeader user={session.user} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
