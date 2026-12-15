"use client";

import * as React from "react";
import { merchantUrl } from "@orion/shared/app-urls";
import { Eye } from "lucide-react";
import { IconButton } from "@orion/ui/icon-button";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";

export function ViewOrganizationButton({ organizationId }: { organizationId: string }) {
  const [loading, setLoading] = React.useState(false);

  async function handleView() {
    setLoading(true);
    try {
      // Establishes the server-authoritative platform-view context (signed
      // cookie scoped to this Super Admin + organization); the Super Admin
      // never becomes a member of the organization.
      await api.post(`/api/platform/organizations/${organizationId}/view`);
      window.location.assign(merchantUrl("/dashboard"));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't open this organization.";
      toast.error(message);
      setLoading(false);
    }
  }

  return (
    <IconButton label="View organization" icon={<Eye />} loading={loading} onClick={handleView} />
  );
}
