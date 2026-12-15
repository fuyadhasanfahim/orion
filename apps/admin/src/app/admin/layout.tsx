import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/session";
import { AdminSidebar } from "./_components/admin-sidebar";
import { AdminHeader } from "./_components/header";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect("/sign-in");
  if (session.user.platformRole !== "SUPER_ADMIN") {
    redirect("/sign-in?reason=admin-required");
  }

  if (session.user.adminPasswordChangeRequired) redirect("/complete-setup");
  if (session.session.adminBootstrapSession) redirect("/sign-in");

  return (
    <div className="flex min-h-screen">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader user={session.user} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
