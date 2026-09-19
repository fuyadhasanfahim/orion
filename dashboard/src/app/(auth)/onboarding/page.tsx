import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { OnboardingFlow } from "./_components/onboarding-flow";

export const metadata: Metadata = { title: "Onboarding — Orion" };

export default function OnboardingPage() {
  return (
    <div>
      <AuthHeader title="Set up your hotel" description="A few details before you get started." />
      <OnboardingFlow />
    </div>
  );
}
