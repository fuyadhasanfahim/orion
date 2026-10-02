"use client";

import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n/provider";

export function PlatformViewBanner({ organizationName }: { organizationName: string }) {
  const t = useT();
  const router = useRouter();

  async function handleExit() {
    await api.post("/api/platform/view/exit");
    router.push("/admin/organizations");
    router.refresh();
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-warning/25 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
      <ShieldAlert className="size-3.5 shrink-0" />
      <span className="truncate">
        Viewing as Platform Admin — <span className="font-semibold">{organizationName}</span>
      </span>
      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={handleExit}>
        {t("Exit")}
      </Button>
    </div>
  );
}
