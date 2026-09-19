"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, RotateCcw, Settings, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { ROLE_LABELS, mockSignOut, resetMockAuth, type Role } from "@/lib/mock-auth";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function UserMenu({ name, email, role }: { name: string; email: string; role: Role }) {
  const router = useRouter();

  function handleSignOut() {
    mockSignOut();
    router.push("/sign-in");
    router.refresh();
  }

  function handleResetDemo() {
    resetMockAuth();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Account menu"
        >
          <Avatar fallback={initials(name)} size="sm" status="online" />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-60">
        <DropdownLabel className="space-y-0.5">
          <p className="truncate font-medium text-foreground">{name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>
        </DropdownLabel>
        <DropdownSeparator />
        <DropdownItem disabled>
          <User />
          Profile · {ROLE_LABELS[role]}
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/settings">
            <Settings />
            Settings
          </Link>
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem onSelect={handleResetDemo}>
          <RotateCcw />
          Reset demo state
        </DropdownItem>
        <DropdownItem destructive onSelect={handleSignOut}>
          <LogOut />
          Sign out
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
