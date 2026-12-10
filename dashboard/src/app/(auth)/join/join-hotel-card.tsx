"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";

export function JoinHotelCard({
  token,
  email,
  organizationName,
  role,
}: {
  token: string;
  email: string;
  organizationName?: string;
  role?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      // The server also makes the joined hotel the active one.
      await api.post(`/api/invitations/${encodeURIComponent(token)}/accept`);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't accept the invitation.");
      setBusy(false);
    }
  }

  return (
    <Card variant="elevated" className="p-2">
      <CardContent className="space-y-4 pt-4">
        <p className="text-sm text-foreground">
          You&rsquo;re invited to join <strong>{organizationName ?? "a hotel"}</strong>
          {role ? ` as ${role.charAt(0)}${role.slice(1).toLowerCase()}` : ""}. The invitation was sent to{" "}
          <strong>{email}</strong>.
        </p>
        <p className="text-xs text-muted-foreground">
          You&rsquo;ll keep access to your other hotels — switch between them from the hotel name at the top.
        </p>
        {error && <Alert variant="destructive">{error}</Alert>}
        <Button className="w-full" loading={busy} loadingText="Joining…" onClick={accept}>
          Accept invitation
        </Button>
      </CardContent>
    </Card>
  );
}
