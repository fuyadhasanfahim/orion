import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getServerSession } from "@/lib/auth/session";
import { ONBOARDING_COOKIE, isOnboardingComplete } from "@/lib/onboarding-status";
import { TenantSidebar } from "./_components/tenant-sidebar";
import { Header } from "./_components/header";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Proxy already enforces this optimistically; this is the real,
  // database-backed check for a Server Component that renders user data.
  const session = await getServerSession();
  if (!session) redirect("/sign-in");

  const cookieStore = await cookies();
  if (!isOnboardingComplete(cookieStore.get(ONBOARDING_COOKIE)?.value)) redirect("/onboarding");

  return (
    <div className="flex min-h-screen">
      <TenantSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={session.user} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
