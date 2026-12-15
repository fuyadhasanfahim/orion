import type { Metadata } from "next";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { ForgotPasswordFlow } from "@orion/ui/auth/forgot-password-flow";

export const metadata: Metadata = { title: "Forgot password — Orion Admin" };

export default function ForgotPasswordPage() {
  return (
    <div>
      <AuthHeader
        title="Reset your password"
        description="We'll send a verification code to confirm it's you."
      />
      <ForgotPasswordFlow />
    </div>
  );
}
