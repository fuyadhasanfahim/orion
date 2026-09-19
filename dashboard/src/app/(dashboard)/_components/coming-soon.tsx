import type { LucideIcon } from "lucide-react";
import { Construction } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function ComingSoon({
  title,
  description,
  icon: Icon = Construction,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <EmptyState
          icon={<Icon />}
          title={`${title} is coming soon`}
          description={description ?? "This part of Orion hasn't been built yet — check back soon."}
        />
      </CardContent>
    </Card>
  );
}
