"use client";

import { Building2, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";

export function OrgSwitcher({ organizationName }: { organizationName: string }) {
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button
          variant="ghost"
          className="max-w-48 justify-start gap-2 px-2"
          aria-label="Switch organization"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Building2 className="size-3.5" />
          </span>
          <span className="truncate text-sm font-medium">{organizationName}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </Button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-64">
        <DropdownLabel>Organizations</DropdownLabel>
        <DropdownItem>
          <Building2 />
          {organizationName}
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem disabled>
          <Plus />
          Add another hotel
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
