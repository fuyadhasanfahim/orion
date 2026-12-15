import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/session";
import { ChangeBootstrapPasswordDialog } from "./change-bootstrap-password-dialog";

export const metadata: Metadata = { title: "Complete setup — Orion Admin" };

export default async function CompleteSetupPage() {
  const session = await getServerSession();
  if (session?.user.platformRole !== "SUPER_ADMIN") redirect("/sign-in");
  if (!session.user.adminPasswordChangeRequired) {
    redirect(session.session.adminBootstrapSession ? "/sign-in" : "/admin");
  }

  return <ChangeBootstrapPasswordDialog />;
}
