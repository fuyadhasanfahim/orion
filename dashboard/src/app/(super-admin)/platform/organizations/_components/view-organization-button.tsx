"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";

export function ViewOrganizationButton({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);

  async function handleView() {
    setLoading(true);
    try {
      // Establishes the server-authoritative platform-view context (signed
      // cookie scoped to this Super Admin + organization); the Super Admin
      // never becomes a member of the organization.
      await api.post(`/api/platform/organizations/${organizationId}/view`);
      router.push("/");
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't open this organization.";
      toast.error(message);
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" icon={<Eye />} loading={loading} onClick={handleView}>
      View Organization
    </Button>
  );
}
