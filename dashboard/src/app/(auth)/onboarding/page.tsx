import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { OnboardingFlow } from "./_components/onboarding-flow";
import { OwnerOrganizationForm } from "./_components/owner-organization-form";

export const metadata: Metadata = { title: "Onboarding — Orion" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div>
      <AuthHeader title="Set up your hotel" description="A few details before you get started." />
      {token ? <OwnerOrganizationForm token={token} /> : <OnboardingFlow />}
    </div>
  );
}
