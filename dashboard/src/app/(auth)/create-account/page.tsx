import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { CreateAccountForm } from "./_components/create-account-form";
import { MOCK_INVITATION } from "@/lib/mock-auth";

export const metadata: Metadata = { title: "Create account — Orion" };

export default function CreateAccountPage() {
  return (
    <div>
      <AuthHeader
        title="Create your account"
        description={`Joining ${MOCK_INVITATION.organizationName} on Orion.`}
      />
      <CreateAccountForm invitedEmail={MOCK_INVITATION.email} />
    </div>
  );
}
