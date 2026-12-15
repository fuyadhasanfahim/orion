"use client";

import { adminUrl } from "@orion/shared/app-urls";
import { ShieldAlert } from "lucide-react";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";

export function PlatformViewBanner({ organizationName }: { organizationName: string }) {
  async function handleExit() {
    await api.post("/api/platform/view/exit");
    window.location.assign(adminUrl("/admin/organizations"));
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-warning/25 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
      <ShieldAlert className="size-3.5 shrink-0" />
      <span className="truncate">
        Viewing as Admin — <span className="font-semibold">{organizationName}</span>
      </span>
      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={handleExit}>
        Exit
      </Button>
    </div>
  );
}
