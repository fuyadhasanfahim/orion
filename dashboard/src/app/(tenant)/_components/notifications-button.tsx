"use client";

import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dropdown,
  DropdownContent,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";

export function NotificationsButton() {
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell />
        </Button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-72 p-2">
        <EmptyState
          icon={<Bell />}
          title="No notifications yet"
          description="This is a placeholder — real alerts will show up here."
        />
      </DropdownContent>
    </Dropdown>
  );
}
