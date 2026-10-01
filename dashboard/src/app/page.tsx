import { redirect } from "next/navigation";

// The app's home is /dashboard; the (tenant) layout there sends a Super
// Admin to /admin and an account without a hotel to /onboarding.
export default function RootPage() {
  redirect("/dashboard");
}
