"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Calendar, Mail, ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert } from "@/components/ui/alert";
import { ROLE_LABELS, mockAcceptInvitation, type MockInvitation } from "@/lib/mock-auth";

const DETAIL_ICONS = { organization: Building2, email: Mail, role: ShieldCheck, invitedBy: UserCheck };

export function InvitationCard({ invitation }: { invitation: MockInvitation }) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleAccept() {
    setLoading(true);
    setError(null);
    try {
      await mockAcceptInvitation();
      router.push("/create-account");
    } catch {
      setError("Couldn't accept the invitation. Please try again.");
      setLoading(false);
    }
  }

  if (invitation.status === "expired") {
    return (
      <Alert variant="destructive" title="This invitation has expired">
        Ask your hotel administrator to send a new invitation.
      </Alert>
    );
  }

  return (
    <Card variant="glass" className="p-2">
      <CardContent className="space-y-5 pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-accent">
            <Calendar className="size-4" />
            <span className="text-sm font-medium">You&rsquo;ve been invited</span>
          </div>
          <Badge variant={invitation.status === "accepted" ? "success" : "warning"} dot>
            {invitation.status === "accepted" ? "Accepted" : "Pending"}
          </Badge>
        </div>

        <div className="space-y-3">
          <InvitationRow
            icon={DETAIL_ICONS.organization}
            label="Organization"
            value={invitation.organizationName}
          />
          <InvitationRow icon={DETAIL_ICONS.email} label="Invited email" value={invitation.email} />
          <InvitationRow
            icon={DETAIL_ICONS.role}
            label="Role"
            value={ROLE_LABELS[invitation.role]}
          />
          <InvitationRow icon={DETAIL_ICONS.invitedBy} label="Invited by" value={invitation.invitedBy} />
        </div>

        <Separator />

        {error && <Alert variant="destructive">{error}</Alert>}

        <Button fullWidth loading={loading} loadingText="Accepting…" onClick={handleAccept}>
          Accept invitation
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Development mode — this invitation is mock data, no email was sent.
        </p>
      </CardContent>
    </Card>
  );
}

function InvitationRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium text-foreground">{value}</p>
      </div>
    </div>
  );
}
