import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { ForgotPasswordFlow } from "./_components/forgot-password-flow";

export const metadata: Metadata = { title: "Forgot password — Orion" };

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
