import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { MOCK_SESSION_COOKIE, parseMockSession } from "@/lib/mock-auth";
import { Sidebar } from "./_components/sidebar";
import { Header } from "./_components/header";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Middleware already enforces this; re-checking here is cheap defense in depth
  // for a Server Component that renders user data.
  const cookieStore = await cookies();
  const session = parseMockSession(cookieStore.get(MOCK_SESSION_COOKIE)?.value);

  if (!session) redirect("/sign-in");
  if (!session.onboardingComplete) redirect("/onboarding");

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={session.user} organization={session.organization} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
