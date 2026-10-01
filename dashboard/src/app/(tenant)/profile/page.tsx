import type { Metadata } from "next";
import { getServerSession } from "@/lib/auth/session";
import { ProfileSettings } from "@/components/account/profile-settings";

export const metadata: Metadata = { title: "Profile — Orion" };

export default async function ProfilePage() {
  // The tenant layout already redirected anyone without a session.
  const session = await getServerSession();
  return <ProfileSettings name={session?.user.name ?? ""} email={session?.user.email ?? ""} />;
}
