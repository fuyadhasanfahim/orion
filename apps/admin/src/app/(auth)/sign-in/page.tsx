import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { SignInForm } from "@orion/ui/auth/sign-in-form";
import { Alert } from "@orion/ui/alert";
import { getServerSession } from "@/lib/auth/session";
import { merchantUrl } from "@orion/shared/app-urls";

export const metadata: Metadata = { title: "Sign in — Orion Admin" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; reason?: string }>;
}) {
  const { setup, reason } = await searchParams;
  const session = await getServerSession();
  if (session?.user.platformRole === "SUPER_ADMIN") {
    if (session.user.adminPasswordChangeRequired) redirect("/complete-setup");
    if (!session.session.adminBootstrapSession) redirect("/admin");
  }
  const accountError = reason === "admin-required" && session?.user.platformRole === "USER"
    ? "No Admin account found for this email. Please try again."
    : undefined;

  return (
    <div>
      <AuthHeader title="Admin sign in" description="Sign in to manage the Orion platform." />
      {setup === "complete" && (
        <div className="mb-5">
          <Alert variant="success">Password changed. Sign in with your new password.</Alert>
        </div>
      )}
      <SignInForm destination="/admin" emailPlaceholder="you@orion.com" accountError={accountError} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <a href={merchantUrl("/sign-in")} className="font-medium text-accent hover:underline">
          Merchant sign in
        </a>
      </p>
    </div>
  );
}
