"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { CircleUser, EllipsisVertical, LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { signOut } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const noop = () => () => {};
/** `theme` is only known on the client — avoids a hydration mismatch. */
function useMounted() {
  return React.useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/** Light / Dark / System as a three-icon toggle; picking one keeps the menu open. */
function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const current = mounted ? theme : undefined;

  return (
    <div className="flex items-center justify-between gap-3 px-2 py-1.5">
      <span className="text-sm text-foreground">Theme</span>
      <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
        {THEMES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              "flex size-7 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              current === value
                ? "bg-tab-active text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The signed-in user, pinned to the bottom of the sidebar: avatar, name and
 * email, with a menu for theme, settings and sign-out.
 */
export function SidebarUser({
  name,
  email,
  settingsHref,
  profileHref = "/profile",
}: {
  name: string;
  email: string;
  profileHref?: string;
  /** Omit where there's no settings page (Super Admin console). */
  settingsHref?: string;
}) {
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface/70"
        >
          <Avatar fallback={initials(name)} size="sm" status="online" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">{email}</span>
          </span>
          <EllipsisVertical className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownTrigger>
      <DropdownContent side="top" align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-60">
        <DropdownLabel className="space-y-0.5">
          <p className="truncate font-medium text-foreground">{name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>
        </DropdownLabel>
        <DropdownSeparator />
        <ThemeSwitcher />
        <DropdownSeparator />
        <DropdownItem asChild>
          <Link href={profileHref}>
            <CircleUser />
            Profile
          </Link>
        </DropdownItem>
        {settingsHref && (
          <DropdownItem asChild>
            <Link href={settingsHref}>
              <Settings />
              Settings
            </Link>
          </DropdownItem>
        )}
        <DropdownItem destructive onSelect={handleSignOut}>
          <LogOut />
          Sign out
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
