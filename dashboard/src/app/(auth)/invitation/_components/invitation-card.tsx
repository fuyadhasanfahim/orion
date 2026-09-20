"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calendar, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { InvitationType } from "@/lib/invitation";

export function InvitationCard({
  email,
  expiresAt,
  token,
  type,
}: {
  email: string;
  expiresAt: string;
  token: string;
  type: InvitationType;
}) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);

  function handleAccept() {
    setLoading(true);
    router.push(`/create-account?token=${encodeURIComponent(token)}`);
  }

  return (
    <Card variant="glass" className="p-2">
      <CardContent className="space-y-5 pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-accent">
            <Calendar className="size-4" />
            <span className="text-sm font-medium">You&rsquo;ve been invited</span>
          </div>
          <Badge variant="warning" dot>
            Pending
          </Badge>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Mail className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Invited email</p>
              <p className="truncate text-sm font-medium text-foreground">{email}</p>
            </div>
          </div>
          {type === "PLATFORM_OWNER" && (
            <div className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ShieldCheck className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Role</p>
                <p className="truncate text-sm font-medium text-foreground">Hotel Owner</p>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Expires {new Date(expiresAt).toLocaleString()}
        </p>

        <Separator />

        <Button fullWidth loading={loading} loadingText="Accepting…" onClick={handleAccept}>
          Accept invitation
        </Button>
      </CardContent>
    </Card>
  );
}
