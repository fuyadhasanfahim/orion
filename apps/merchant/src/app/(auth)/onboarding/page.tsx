import { adminUrl } from "@orion/shared/app-urls";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { OnboardingFlow } from "./_components/onboarding-flow";
import { getServerSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";
import { isOwner } from "@/lib/tenant/access";

export const metadata: Metadata = { title: "Set up your hotel — Orion" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const session = await getServerSession();
  if (!session) redirect("/sign-in");
  if (session.user.platformRole === "SUPER_ADMIN") redirect(adminUrl("/admin"));

  // Already has a hotel: finished setup (or isn't its owner) → dashboard;
  // otherwise resume at the rooms step. An invitation link for another hotel
  // still creates that one.
  const tenant = await getTenantContext();
  if (tenant && !token && (tenant.onboarded || !isOwner(tenant.access))) redirect("/dashboard");
  const existing = tenant && !token && !tenant.onboarded ? tenant : null;

  return (
    <div>
      <AuthHeader
        title={existing ? `Finish setting up ${existing.organization.name}` : "Set up your hotel"}
        description="A few minutes now and your front desk is ready to take bookings."
      />
      <OnboardingFlow token={token} existing={existing} />
    </div>
  );
}
