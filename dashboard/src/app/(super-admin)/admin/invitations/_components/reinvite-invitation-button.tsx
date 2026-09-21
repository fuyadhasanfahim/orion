"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { OWNER_INVITATIONS_QUERY_KEY } from "./invitations-query";

export function ReinviteInvitationButton({ invitationId }: { invitationId: string }) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = React.useState(false);

  async function handleReinvite() {
    setLoading(true);
    try {
      await api.post(`/api/platform/invitations/${invitationId}/reinvite`);
      toast.success("A fresh invitation was sent.");
      await queryClient.invalidateQueries({ queryKey: OWNER_INVITATIONS_QUERY_KEY });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't resend the invitation.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      icon={<Send />}
      loading={loading}
      loadingText="Re-inviting…"
      onClick={handleReinvite}
    >
      Re-invite
    </Button>
  );
}
